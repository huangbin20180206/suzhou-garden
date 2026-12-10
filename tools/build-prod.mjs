#!/usr/bin/env node
// 生产模块构建（2026-11-28 · polish3 第 4 批）：把站点按"能离线跑起来的最小集合"拷进 dist/，
// src/*.js 逐个模块用 esbuild transform 压缩。
//
// ── 取舍 ────────────────────────────────────────────────────────────────
//   · **保留 ESM 模块图，不打单包**：每个 src/*.js 单独 transform（format:'esm'），import/export
//     原样留着、相对路径不改。打成单包会改变模块求值顺序（本项目若干模块有顶层副作用与
//     HOOKS 注册顺序依赖），风险大于收益。
//   · 参数：minify + charset:'utf8'（中文字符串不转义成 \uXXXX，字节更小、可读）+ keepNames
//     （函数/类的 .name 不被改名 —— 诊断日志与少量按名分派依赖它）。target 不设（=esnext），
//     不做语法降级，避免语义漂移。
//   · vendor.js 已是 esbuild --minify 产物，原样拷贝；sw.js 不压缩，只把 CACHE 名加构建哈希后缀，
//     让每次生产构建自动换应用壳桶（源码 sw.js 与开发入口不变）。资产桶 ASSET_CACHE 不动。
//   · 拷贝口径 = sw.js 的 SHELL + MODULES + GLBS 三段，加 assets/manifest.json 里的懒加载件
//     与 vendor/draco/（GLTF 解码器，按需 fetch）。不额外猜测其它文件。
//   · **只用相对路径**：所有输出路径都是相对 dist 根的 posix 路径，index.html / sw.js 本身
//     就只用 ./ 相对引用 ⇒ 可部署在任意子路径下。
//   · dist/manifest.json：每个产物的 bytes + sha256（全长 hex），buildHash = 除 sw.js 外全部
//     产物 (路径, sha256) 排序后的 sha256 前 10 位。
//
// 用法：node tools/build-prod.mjs [--out <dir>] [--quiet]
//       npm run build:prod
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import zlib from 'node:zlib';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { transform } from 'esbuild';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const ESBUILD_OPTS = Object.freeze({ loader: 'js', format: 'esm', minify: true, charset: 'utf8', keepNames: true, legalComments: 'none' });
const CACHE_RE = /const CACHE = '(suzhou-garden-v\d+)';/;

const sha256 = (buf) => crypto.createHash('sha256').update(buf).digest('hex');
const gz = (buf) => zlib.gzipSync(buf, { level: 9 }).length;
const rel = (u) => u.replace(/^\.\//, '');

/** 从 sw.js 源文本里取一个数组常量（SHELL / MODULES / GLBS）的字符串成员 */
export function swList(swSrc, name){
  const m = swSrc.match(new RegExp('const ' + name + ' = \\[([\\s\\S]*?)\\n\\];'));
  if (!m) throw new Error('sw.js 里找不到 ' + name);
  const body = m[1].replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
  return [...body.matchAll(/'([^']+)'/g)].map(x => x[1]);
}

/** 构建计划：哪些文件压缩、哪些原样拷贝（全部为相对 posix 路径） */
export function plan(root = ROOT){
  const swSrc = fs.readFileSync(path.join(root, 'sw.js'), 'utf8');
  const modules = swList(swSrc, 'MODULES').map(rel);
  const shell = swList(swSrc, 'SHELL').map(rel).filter(Boolean);   // './' 是导航别名，落到 index.html
  const glbs = swList(swSrc, 'GLBS').map(rel);
  const amf = JSON.parse(fs.readFileSync(path.join(root, 'assets/manifest.json'), 'utf8'));
  const lazy = (amf.assets || []).map(a => a.url);
  const draco = fs.readdirSync(path.join(root, 'vendor/draco')).filter(f => !f.startsWith('.')).map(f => 'vendor/draco/' + f);
  const copy = [...new Set([...shell.filter(p => !modules.includes(p)), ...glbs, ...lazy, ...draco])].sort();
  for (const p of [...modules, ...copy]){
    if (path.isAbsolute(p) || p.split('/').includes('..')) throw new Error('非相对路径：' + p);
    if (!fs.existsSync(path.join(root, p))) throw new Error('清单成员不存在：' + p);
  }
  return { modules, copy, swSrc };
}

/** 纯路径校验；注入 win32 可在任何宿主回归 Windows 大小写与卷根边界。 */
export function assertSafeOut(root, out, paths = path){
  const canonical = (p) => paths.sep === '\\' ? paths.resolve(p).toLowerCase() : paths.resolve(p);
  const r = canonical(root), o = canonical(out);
  const contains = (base, target) => {
    const rel = paths.relative(base, target);
    return rel === '' || (!paths.isAbsolute(rel) && rel !== '..' && !rel.startsWith('..' + paths.sep));
  };
  if (contains(o, r)) throw new Error('输出目录不能是源码根或其祖先：' + out);
  for (const d of ['.git', '.github', 'node_modules', 'src', 'assets', 'vendor', 'probe', 'tools', 'docs', 'icons']){
    if (contains(paths.join(r, d), o)) throw new Error('输出目录不能落在源码目录里：' + out);
  }
}

// out 可以尚未创建；解析最近的既有祖先，防止 junction / symlink 别名绕过源码保护。
function realOutputPath(out){
  let current = out;
  const suffix = [];
  while (!fs.existsSync(current)){
    const parent = path.dirname(current);
    if (parent === current) throw new Error('输出目录缺少既有祖先：' + out);
    suffix.unshift(path.basename(current));
    current = parent;
  }
  return path.resolve(fs.realpathSync(current), ...suffix);
}

// 临时目录与最终目录保持同一父目录，完成后只移动目录；编译失败时旧 dist 从未触碰。
function reserveSibling(out, kind){
  const parent = path.dirname(out);
  fs.mkdirSync(parent, { recursive: true });
  return fs.mkdtempSync(path.join(parent, '.' + path.basename(out) + '.' + kind + '-'));
}

function replaceOutput(temp, out){
  let backupDir = null;
  let backup = null;
  let moved = false;
  try {
    if (fs.existsSync(out)){
      if (fs.lstatSync(out).isSymbolicLink()) throw new Error('输出路径不能是符号链接：' + out);
      backupDir = reserveSibling(out, 'backup');
      backup = path.join(backupDir, 'previous');
      fs.renameSync(out, backup);
      moved = true;
    }
    fs.renameSync(temp, out);
  } catch (error){
    if (moved && !fs.existsSync(out) && backup && fs.existsSync(backup)){
      try { fs.renameSync(backup, out); }
      catch (restoreError){ error.message += '；恢复旧输出失败，备份保留于 ' + backup + '：' + restoreError.message; }
    }
    if (backupDir && (!backup || !fs.existsSync(backup))) fs.rmSync(backupDir, { recursive: true, force: true });
    throw error;
  }
  if (backupDir){
    try { fs.rmSync(backupDir, { recursive: true, force: true }); }
    catch (error){ console.warn('[build-prod] 新输出已发布，但旧输出备份清理失败：' + backupDir + ' (' + error.message + ')'); }
  }
}

/** 执行构建。返回 { manifest, stats }。 */
export async function buildProd({ root = ROOT, out = path.join(ROOT, 'dist') } = {}){
  root = path.resolve(root); out = path.resolve(out);
  assertSafeOut(root, out);
  if (fs.existsSync(out) && !fs.statSync(out).isDirectory()) throw new Error('输出路径必须是目录：' + out);
  assertSafeOut(fs.realpathSync(root), realOutputPath(out));
  const { modules, copy, swSrc } = plan(root);
  const temp = reserveSibling(out, 'tmp');
  try {
    const files = {};
    const write = (p, buf) => {
      const dst = path.join(temp, p);
      fs.mkdirSync(path.dirname(dst), { recursive: true });
      fs.writeFileSync(dst, buf);
      files[p] = { bytes: buf.length, sha256: sha256(buf) };
    };
    const stats = { modules: { count: 0, raw: 0, min: 0, rawGz: 0, minGz: 0 }, copied: { count: 0, bytes: 0 } };
    for (const p of modules){
      const src = fs.readFileSync(path.join(root, p));
      const r = await transform(src.toString('utf8'), { ...ESBUILD_OPTS, sourcefile: p });
      const buf = Buffer.from(r.code, 'utf8');
      write(p, buf);
      const s = stats.modules;
      s.count++; s.raw += src.length; s.min += buf.length; s.rawGz += gz(src); s.minGz += gz(buf);
    }
    for (const p of copy){
      const buf = fs.readFileSync(path.join(root, p));
      write(p, buf);
      stats.copied.count++; stats.copied.bytes += buf.length;
    }
    const buildHash = sha256(Object.keys(files).sort().map(p => p + '\0' + files[p].sha256).join('\n')).slice(0, 10);
    const m = swSrc.match(CACHE_RE);
    if (!m) throw new Error('sw.js 里找不到 CACHE 常量');
    const cache = m[1] + '-' + buildHash;
    const swOut = swSrc.replace(CACHE_RE, () => "const CACHE = '" + cache + "';  // build:prod 构建哈希后缀（源码 " + m[1] + '）');
    write('sw.js', Buffer.from(swOut, 'utf8'));
    const manifest = { version: 1, buildHash, cache, sourceCache: m[1], moduleCount: modules.length, files: Object.fromEntries(Object.keys(files).sort().map(p => [p, files[p]])) };
    fs.writeFileSync(path.join(temp, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n');
    replaceOutput(temp, out);
    return { manifest, stats };
  } catch (error){
    fs.rmSync(temp, { recursive: true, force: true });
    throw error;
  }
}

const kb = (n) => (n / 1024).toFixed(1) + ' KiB';
export function report({ manifest, stats }){
  const s = stats.modules, pct = (a, b) => ((1 - a / b) * 100).toFixed(1) + '%';
  return [
    '[build-prod] buildHash ' + manifest.buildHash + ' · CACHE ' + manifest.cache,
    '[build-prod] 模块 ' + s.count + ' 个：原始 ' + s.raw + ' B (' + kb(s.raw) + ') → 压缩 ' + s.min + ' B (' + kb(s.min) + ')，−' + pct(s.min, s.raw),
    '[build-prod] gzip -9：原始 ' + s.rawGz + ' B (' + kb(s.rawGz) + ') → 压缩 ' + s.minGz + ' B (' + kb(s.minGz) + ')，−' + pct(s.minGz, s.rawGz),
    '[build-prod] 原样拷贝 ' + stats.copied.count + ' 个文件 ' + stats.copied.bytes + ' B；dist 共 ' + Object.keys(manifest.files).length + ' 个产物 + manifest.json',
  ].join('\n');
}

/** 命令行解析必须先完成；缺失 --out 值绝不能退化成清理调用目录。 */
export function parseBuildArgs(argv){
  const parsed = { out: path.join(ROOT, 'dist'), quiet: false };
  let seenOut = false;
  for (let i = 0; i < argv.length; i++){
    const arg = argv[i];
    if (arg === '--quiet') parsed.quiet = true;
    else if (arg === '--out'){
      const value = argv[++i];
      if (seenOut || !value || !value.trim() || value.startsWith('-')) throw new Error('--out 需要且只接受一个非空目录参数');
      seenOut = true;
      parsed.out = path.resolve(value);
    } else throw new Error('不认识的参数：' + arg);
  }
  return parsed;
}

async function main(){
  const { out, quiet } = parseBuildArgs(process.argv.slice(2));
  const result = await buildProd({ out });
  if (!quiet) console.log(report(result));
  console.log('[build-prod] 输出 → ' + path.relative(process.cwd(), out) + '/');
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href){
  main().catch(e => { console.error('[build-prod] 失败：' + (e && e.message || e)); process.exitCode = 1; });
}
