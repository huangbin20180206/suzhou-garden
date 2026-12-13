// 材质键存在性守卫：src/*.js 里每一处 `MAT.<键>` 都必须在 01-materials.js 里真的有定义。
// 用法: node probe/mat-key-guard.mjs
//
// 为什么需要它（2026-12-09 上元灯夜白光事件）：
//   04-buildings 写 `mesh(box(...), MAT.paving, …)`，而 MAT 里从来没有 `paving` 这个键。
//   `new THREE.Mesh(geo, undefined)` 被 three **静默兜底**成纯白 MeshBasicMaterial（不吃光照），
//   所以：不报错、不崩溃、registry/drawStats 全对、门禁全绿 —— 只有画面在夜里变成发光白板。
//   这一类"看名字该有、实际没有"的静默失败，只能靠静态比对钉住。
//
// 判据分两层：
//   ① 硬判：`MAT.x` 被引用，且 `x` 既不在 01-materials.js 的 MAT 字面量里，
//      也没有 `MAT.x = ...` / `Object.assign(MAT, …)` 之类的**静态可判定**赋值 ⇒ 红。
//   ② 白名单：动态建键（运行时按条件赋值、或从别的模块注入）写进 DYNAMIC_KEYS，
//      要求这些键**确实出现在某处 `MAT.x =`**，否则清单本身过期了 ⇒ 红。
//      白名单只登记"有据可查的动态键"，不登记来路不明的名字。
//
// 2026-12-13 复核补：
//   ③ **加负例自检**。此前这道门一条自检都没有 —— 而它守的正是"静默降级"这类最难发现的缺陷，
//      判据自己失灵的后果和没有这道门一模一样（本项目其它门都带变异自检，这条是唯一例外）。
//      自检不写盘：判据抽成纯函数，喂变异副本即可。
//   ④ **登记进 verify-all 的 SUITES**。它此前只挂在 `npm run audit` 上，而 CI 与 `npm run verify`
//      从不调用 audit ⇒ 门存在、却从未运行。见 SUITES 里那条注释。
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SRC = path.join(ROOT, 'src');

/* 字面量之外的键：全部有 `MAT.<键> = …` 的静态赋值可查（列在这里只是为了让判据 ② 有白名单可比） */
const DYNAMIC_KEYS = new Set([
  'porcelain', 'celadon', 'celadonVat', 'vatWater', 'bronze', 'goBoardFace',
  'goStoneBlack', 'goStoneWhite', 'wellStone', 'paveBed', 'pebbleCool', 'pebbleWarm',
]);

/* ── 判据内核（纯函数）────────────────────────────────────────────────────
   入参是"能按文件名读源码"的能力 + 文件清单 + 白名单，出参是结论。
   抽成纯函数**只为了自检能在内存里造变异副本**（对真仓库零写入）——判据本身一行没改。
   ⚠️ 任何一个"抽不到就跳过"的分支都必须返回 fatal：门可以红，但不能静默变绿。 */
function analyze(read, files, dynamicKeys){
  /* ① 解析 01-materials.js 里 MAT 字面量的键 */
  const matSrc = read('01-materials.js');
  if (matSrc == null) return { fatal: '读不到 src/01-materials.js' };
  const litStart = matSrc.indexOf('export const MAT = {');
  if (litStart < 0) return { fatal: '找不到 `export const MAT = {`，判据失效' };
  let depth = 0, end = -1;
  for (let i = matSrc.indexOf('{', litStart); i < matSrc.length; i++){
    if (matSrc[i] === '{') depth++;
    else if (matSrc[i] === '}'){ depth--; if (depth === 0){ end = i; break; } }
  }
  if (end < 0) return { fatal: 'MAT 字面量括号不闭合' };
  const literal = matSrc.slice(litStart, end);

  /* 只认顶层键：`  key: …` —— 用缩进两格 + 不以 // 开头筛，避免把注释里的 `xx: ` 当键 */
  const literalKeys = new Set();
  for (const line of literal.split('\n')){
    const m = line.match(/^\s{2}([A-Za-z_$][\w$]*)\s*:/);
    if (m) literalKeys.add(m[1]);
  }
  if (literalKeys.size < 40){
    return { fatal: `只解析到 ${literalKeys.size} 个键，解析规则可能已与源码格式脱节` };
  }

  /* ② 全 src 的 MAT.<键> 引用 */
  const refs = new Map();          // key -> Set(file)
  for (const f of files){
    const src = read(f) || '';
    /* 去掉行注释，避免把注释里的 `MAT.xxx` 当引用 */
    const code = src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1');
    for (const m of code.matchAll(/\bMAT\.([A-Za-z_$][\w$]*)/g)){
      if (!refs.has(m[1])) refs.set(m[1], new Set());
      refs.get(m[1]).add(f);
    }
  }

  /* ③ 静态可判定的赋值：`MAT.x =` / `Object.assign(MAT,` */
  const assigned = new Set();
  let hasAssignAll = false;
  for (const f of files){
    const src = read(f) || '';
    for (const m of src.matchAll(/\bMAT\.([A-Za-z_$][\w$]*)\s*=(?!=)/g)) assigned.add(m[1]);
    if (/Object\.assign\(\s*MAT\b/.test(src)) hasAssignAll = true;
  }

  /* ── 判定 ── */
  const problems = [];
  for (const [key, where] of [...refs].sort()){
    if (literalKeys.has(key)) continue;
    if (assigned.has(key)) continue;
    if (dynamicKeys.has(key)) continue;
    problems.push(`MAT.${key} 被引用但未定义 —— ${[...where].join(', ')}`);
  }

  /* 白名单不能过期：登记了却查不到 `MAT.x =` 的，说明源码已经不这么写了 */
  const staleDynamic = [];
  for (const k of dynamicKeys){
    if (!assigned.has(k) && !literalKeys.has(k)) staleDynamic.push(k);
  }
  return { literalKeys, refs, problems, staleDynamic, hasAssignAll };
}

/* ── 真实仓库：读磁盘 ───────────────────────────────────────────────────── */
const files = fs.readdirSync(SRC).filter(f => f.endsWith('.js'));
const readDisk = (f) => {
  try { return fs.readFileSync(path.join(SRC, f), 'utf8'); } catch { return null; }
};

/* ── 自检（判据有牙）────────────────────────────────────────────────────── */
function selfcheck(){
  const fails = [];
  const real = analyze(readDisk, files, DYNAMIC_KEYS);

  /* 正例：真源码不许红 */
  if (real.fatal) fails.push(`正例：真源码被判据内核拒收（${real.fatal}）—— 门会永远红`);
  else if (real.problems.length || real.staleDynamic.length)
    fails.push(`正例：真源码不该红，却红了 ${real.problems.length + real.staleDynamic.length} 条`);
  else console.log(`  ✓ 正例：真源码 ${real.literalKeys.size} 个字面量键 + ${DYNAMIC_KEYS.size} 个动态键，零问题`);

  /* 变异 A：往某个模块里塞一处引用、但不给它任何定义 ⇒ ① 硬判必须红。
     为什么挑 03-factory.js：它是最短的基础设施模块，塞个假键不会撞上别的判据。 */
  const fakeA = { '01-materials.js': readDisk('01-materials.js'), '03-factory.js': (readDisk('03-factory.js') || '') + '\nconst _x = MAT.zzzNoSuchKeySelftest;\n' };
  const rA = analyze((f) => fakeA[f] ?? readDisk(f), files, DYNAMIC_KEYS);
  const caughtA = !rA.fatal && rA.problems.some(p => p.includes('zzzNoSuchKeySelftest'));
  if (!caughtA) fails.push('变异 A（引用了不存在的 MAT 键）竟未报红 —— 判据 ① 没牙');
  else console.log('  ✓ 负例 A：引用不存在的 `MAT.zzzNoSuchKeySelftest` ⇒ 硬判报红（有牙）');

  /* 变异 B：白名单里塞一个既无定义也无赋值的键 ⇒ ② 白名单过期判据必须红。
     这条守的是"白名单本身"——它一旦失控，就成了绕过 ① 的后门。 */
  const ghost = new Set([...DYNAMIC_KEYS, 'zzzGhostKeySelftest']);
  const rB = analyze(readDisk, files, ghost);
  const caughtB = !rB.fatal && rB.staleDynamic.includes('zzzGhostKeySelftest');
  if (!caughtB) fails.push('变异 B（白名单里的键无处赋值）竟未报红 —— 判据 ② 没牙，白名单等于后门');
  else console.log('  ✓ 负例 B：白名单里塞一个无对应赋值的键 ⇒ 过期判据报红（有牙）');

  /* 变异 C：把 MAT 字面量掏空 ⇒ 解析前提判据必须红（而不是"解析到 0 个键、零问题、全绿"）。 */
  const fakeC = { '01-materials.js': 'export const MAT = {\n};\n' };
  const rC = analyze((f) => fakeC[f] ?? readDisk(f), files, DYNAMIC_KEYS);
  if (!rC.fatal) fails.push('变异 C（MAT 字面量被掏空）竟未报红 —— 解析前提失守时门会静默变绿');
  else console.log(`  ✓ 负例 C：MAT 字面量被掏空 ⇒ 前提判据报红（有牙）— ${rC.fatal}`);

  /* 变异 D：01-materials.js 改名/丢失 ⇒ 必须红，不许把"读不到"当成"全部有定义"。 */
  const rD = analyze((f) => (f === '01-materials.js' ? null : readDisk(f)), files, DYNAMIC_KEYS);
  if (!rD.fatal) fails.push('变异 D（01-materials.js 读不到）竟未报红 —— 缺文件会被当成"全绿"');
  else console.log('  ✓ 负例 D：01-materials.js 读不到 ⇒ 报红（有牙）');

  return fails;
}

/* ── 主流程 ─────────────────────────────────────────────────────────────── */
const res = analyze(readDisk, files, DYNAMIC_KEYS);
console.log('  ── 负例自检（探针自证能红）──');
const selfFails = selfcheck();
console.log(`\n[mat-key-guard] 自检 ${selfFails.length === 0 ? 'ALL PASS' : 'FAILED'}（4 变异 + 1 阳性对照）`);
for (const f of selfFails) console.error(`  ✗ ${f}`);

let red = selfFails.length > 0;

if (res.fatal){
  console.error(`  ✗ ${res.fatal}`);
  red = true;
} else if (res.problems.length || res.staleDynamic.length){
  for (const p of res.problems) console.error('  ✗ ' + p);
  for (const k of res.staleDynamic) console.error(`  ✗ 白名单 \`${k}\` 已无对应赋值（清单过期，删掉它或修正源码）`);
  if (res.hasAssignAll) console.error('  （注意：存在 Object.assign(MAT, …)，动态键清单可能需同步）');
  console.error(`[mat-key-guard] FAILED（${res.problems.length} 处未定义 + ${res.staleDynamic.length} 处过期白名单）`);
  red = true;
} else {
  console.log(`[mat-key-guard] ALL PASS（MAT 字面量 ${res.literalKeys.size} 键 + 动态 ${DYNAMIC_KEYS.size} 键；扫描 ${res.refs.size} 个被引用的键、${files.length} 个模块）`);
}
process.exit(red ? 1 : 0);
