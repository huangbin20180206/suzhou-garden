// @guards: tools/build-prod.mjs, sw.js, package.json
// 生产模块构建 tools/build-prod.mjs 的纯 node 单测（2026-11-28 · polish3 第 4 批）。
// 在系统临时目录构建，不碰仓库里的 dist/；不启动浏览器。
// 判据：① 清单哈希/字节与产物逐个一致、无清单外文件；② 构建前后源码文件逐字节不变；
//       ③ dist 与 src 不混用（输出目录拒绝落在源码里；每个 dist 模块都是压缩产物而非源码拷贝）；
//       ④ 模块个数 = sw.js 的 MODULES；⑤ 相对 import 全部在 dist 内可解析、无绝对路径（子路径部署）；
//       ⑥ dist/sw.js 的 CACHE = 源码 CACHE + '-' + buildHash，其余与源码 sw.js 一致；⑦ 同输入两次构建哈希相同。
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { buildProd, plan, swList, ROOT } from '../tools/build-prod.mjs';

const sha = (p) => crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex');
function walk(dir, base = dir, acc = []){
  for (const e of fs.readdirSync(dir, { withFileTypes: true })){
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p, base, acc); else acc.push(path.relative(base, p).split(path.sep).join('/'));
  }
  return acc.sort();
}
function snapshot(){
  const files = ['sw.js', 'index.html', 'vendor.js', 'manifest.webmanifest', ...fs.readdirSync(path.join(ROOT, 'src')).map(f => 'src/' + f)];
  return Object.fromEntries(files.map(f => [f, sha(path.join(ROOT, f))]));
}

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'build-prod-unit-'));
const outA = path.join(tmp, 'a'), outB = path.join(tmp, 'b');
const before = snapshot();
const A = await buildProd({ out: outA });
const B = await buildProd({ out: outB });
const after = snapshot();
test.after(() => fs.rmSync(tmp, { recursive: true, force: true }));

test('① 清单与产物一致：每个文件的 bytes/sha256 对得上，且没有清单外文件', () => {
  const mf = JSON.parse(fs.readFileSync(path.join(outA, 'manifest.json'), 'utf8'));
  assert.deepEqual(mf, A.manifest);
  const disk = walk(outA).filter(p => p !== 'manifest.json');
  assert.deepEqual(disk, Object.keys(mf.files).sort());
  for (const [p, info] of Object.entries(mf.files)){
    const full = path.join(outA, p);
    assert.equal(fs.statSync(full).size, info.bytes, p + ' bytes');
    assert.equal(sha(full), info.sha256, p + ' sha256');
  }
});

test('② 构建不改动任何源码文件', () => {
  assert.deepEqual(after, before);
});

test('③ dist 与 src 不混用', async () => {
  for (const bad of [ROOT, path.join(ROOT, 'src'), path.join(ROOT, 'src', 'x'), path.join(ROOT, 'assets', 'dist'), path.dirname(ROOT)]){
    await assert.rejects(buildProd({ out: bad }), /输出目录/, bad);
  }
  for (const p of Object.keys(A.manifest.files).filter(p => p.startsWith("src/"))){
    const src = fs.readFileSync(path.join(ROOT, p)), out = fs.readFileSync(path.join(outA, p));
    assert.ok(out.length < src.length, p + ' 应是压缩产物');
    assert.notEqual(sha(path.join(outA, p)), before[p], p + ' 不应是源码原样拷贝');
  }
});

test('④ 模块个数与 sw.js 的 MODULES 一致', () => {
  const mods = swList(fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8'), 'MODULES').map(u => u.replace(/^\.\//, ''));
  const srcOnDisk = fs.readdirSync(path.join(ROOT, 'src')).filter(f => f.endsWith('.js')).map(f => 'src/' + f).sort();
  assert.deepEqual([...mods].sort(), srcOnDisk);
  assert.equal(A.manifest.moduleCount, mods.length);
  assert.equal(A.stats.modules.count, mods.length);
  assert.deepEqual(Object.keys(A.manifest.files).filter(p => p.startsWith('src/')).sort(), [...mods].sort());
  assert.deepEqual(plan().modules, mods);
});

test('⑤ 相对 import 全在 dist 内可解析；index.html 无根绝对路径（子路径部署）', () => {
  const have = new Set(Object.keys(A.manifest.files));
  for (const p of Object.keys(A.manifest.files).filter(p => p.endsWith('.js') && p.startsWith('src/'))){
    const code = fs.readFileSync(path.join(outA, p), 'utf8');
    const specs = [...code.matchAll(/(?:\bfrom\s*|\bimport\s*\(?\s*)["'](\.{1,2}\/[^"']+)["']/g)].map(m => m[1]);
    for (const s of specs){
      const target = path.posix.normalize(path.posix.join(path.posix.dirname(p), s));
      assert.ok(!target.startsWith('..'), p + ' 引用越出 dist：' + s);
      assert.ok(have.has(target), p + ' 引用缺件：' + s);
    }
  }
  const html = fs.readFileSync(path.join(outA, 'index.html'), 'utf8');
  assert.doesNotMatch(html, /\b(?:src|href)\s*=\s*["']\/(?!\/)/, 'index.html 不得用 / 开头的绝对路径');
  for (const p of Object.keys(A.manifest.files)) assert.ok(!p.startsWith('/') && !p.includes('..'), p);
});

test('⑥ dist/sw.js 只换 CACHE 名（加构建哈希后缀），源码 sw.js 不变', () => {
  const src = fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8');
  const out = fs.readFileSync(path.join(outA, 'sw.js'), 'utf8');
  const cur = src.match(/const CACHE = '(suzhou-garden-v\d+)';/)[1];
  assert.equal(A.manifest.sourceCache, cur);
  assert.equal(A.manifest.cache, cur + '-' + A.manifest.buildHash);
  assert.match(A.manifest.buildHash, /^[0-9a-f]{10}$/);
  assert.ok(out.includes("const CACHE = '" + A.manifest.cache + "';"));
  const strip = (s) => s.replace(/^const CACHE = .*$/m, '');
  assert.equal(strip(out), strip(src));
  assert.ok(A.manifest.cache.startsWith('suzhou-garden-v'), 'activate 清旧壳的前缀判据仍成立');
});

test('⑦ 同输入两次构建结果一致（哈希可复现）', () => {
  assert.equal(B.manifest.buildHash, A.manifest.buildHash);
  assert.deepEqual(B.manifest.files, A.manifest.files);
});
