// 发版打 tag（2026-11-29 · polish5 第 3 项）
//
// 用法：
//   node tools/release.mjs                 # 取 package.json 的版本，校验通过后打 v<版本> 注释 tag（不 push）
//   node tools/release.mjs 1.2.0           # 显式版本（必须与 package.json 一致）
//   node tools/release.mjs --dry-run       # 只校验，不打 tag
//   node tools/release.mjs --notes 1.2.0   # 只把 CHANGELOG 里该版本的那一段打到 stdout（release.yml 用它写 Release 说明）
//
// 校验（任何一条不过 ⇒ exit 1，不打 tag）：
//   ① 版本号是 x.y.z 语义化版本；
//   ② CHANGELOG.md 有 `## [x.y.z]` 段，且正文非空；
//   ③ package.json 与 package-lock.json（顶层与 packages[""]）版本 = x.y.z；
//   ④ 工作区干净（git status --porcelain 为空，含未跟踪文件）；
//   ⑤ tag v<x.y.z> 尚不存在。
// 打完提示下一步：git push origin v<x.y.z>（推 tag 即触发 .github/workflows/release.yml）。
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

export const SEMVER = /^\d+\.\d+\.\d+$/;

/** 取 CHANGELOG 里 `## [ver]` 到下一个 `## ` 之间的正文（不含标题行，去首尾空行）；没有 ⇒ null。 */
export function changelogSection(text, version){
  const lines = String(text).replace(/\r\n/g, '\n').split('\n');
  const esc = version.replace(/\./g, '\\.');
  const head = new RegExp(`^## \\[${esc}\\](\\s|$)`);
  const i = lines.findIndex(l => head.test(l));
  if (i < 0) return null;
  let j = i + 1;
  while (j < lines.length && !/^## /.test(lines[j])) j++;
  return lines.slice(i + 1, j).join('\n').trim();
}

/** 纯校验：返回问题列表（空 = 通过）。 */
export function checkRelease({ version, pkg, lock, changelog, dirty, tags = [] }){
  const problems = [];
  if (!SEMVER.test(version || '')) problems.push(`版本号不是 x.y.z：${version}`);
  const sec = changelogSection(changelog || '', version || '');
  if (sec == null) problems.push(`CHANGELOG.md 里没有 "## [${version}]" 这一段`);
  else if (!sec) problems.push(`CHANGELOG.md 的 [${version}] 段是空的`);
  if (!pkg || pkg.version !== version) problems.push(`package.json 版本 ${pkg && pkg.version} ≠ ${version}`);
  if (!lock || lock.version !== version) problems.push(`package-lock.json 版本 ${lock && lock.version} ≠ ${version}`);
  else if (lock.packages && lock.packages[''] && lock.packages[''].version !== version)
    problems.push(`package-lock.json packages[""] 版本 ${lock.packages[''].version} ≠ ${version}`);
  if (dirty) problems.push('工作区不干净（先提交或清掉未跟踪文件）：\n' + String(dirty).trim().split('\n').slice(0, 10).map(l => '    ' + l).join('\n'));
  if (tags.includes(`v${version}`)) problems.push(`tag v${version} 已存在`);
  return problems;
}

/** 解析命令行：{ version|null, dryRun, notes }。 */
export function parseArgs(argv){
  const out = { version: null, dryRun: false, notes: false };
  for (const a of argv){
    if (a === '--dry-run') out.dryRun = true;
    else if (a === '--notes') out.notes = true;
    else if (/^v?\d/.test(a)) out.version = a.replace(/^v/, '');
    else throw new Error(`不认识的参数：${a}`);
  }
  return out;
}

function git(args){
  const r = spawnSync('git', args, { cwd: ROOT, encoding: 'utf8' });
  if (r.status !== 0) throw new Error(`git ${args.join(' ')} 失败：${(r.stderr || '').trim()}`);
  return r.stdout;
}

function main(){
  const args = parseArgs(process.argv.slice(2));
  const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');
  const pkg = JSON.parse(read('package.json'));
  const version = args.version || pkg.version;
  const changelog = read('CHANGELOG.md');
  if (args.notes){
    const sec = changelogSection(changelog, version);
    if (!sec){ console.error(`[release] ✗ CHANGELOG.md 里没有 [${version}] 段`); process.exit(1); }
    process.stdout.write(sec + '\n');
    return;
  }
  const lock = JSON.parse(read('package-lock.json'));
  const dirty = git(['status', '--porcelain']);
  const tags = git(['tag', '--list']).split('\n').map(s => s.trim()).filter(Boolean);
  const problems = checkRelease({ version, pkg, lock, changelog, dirty, tags });
  if (problems.length){
    for (const p of problems) console.error('  ✗ ' + p);
    console.error(`[release] FAILED：${problems.length} 项不过，未打 tag`);
    process.exit(1);
  }
  console.log(`  ✓ v${version}：CHANGELOG 有段、package / lock 版本一致、工作区干净、tag 未占用`);
  if (args.dryRun){ console.log('[release] --dry-run：只校验，未打 tag'); return; }
  git(['tag', '-a', `v${version}`, '-m', `release v${version}`]);
  console.log(`[release] 已打 tag v${version}。下一步：git push origin v${version}（触发 .github/workflows/release.yml）`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
