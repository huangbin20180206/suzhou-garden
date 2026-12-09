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

const files = fs.readdirSync(SRC).filter(f => f.endsWith('.js'));
const read = (f) => fs.readFileSync(path.join(SRC, f), 'utf8');

/* ── ① 解析 01-materials.js 里 MAT 字面量的键 ── */
const matSrc = read('01-materials.js');
const litStart = matSrc.indexOf('export const MAT = {');
if (litStart < 0){ console.error('mat-key-guard: 找不到 `export const MAT = {`，判据失效'); process.exit(1); }
let depth = 0, i = matSrc.indexOf('{', litStart), end = -1;
for (; i < matSrc.length; i++){
  if (matSrc[i] === '{') depth++;
  else if (matSrc[i] === '}'){ depth--; if (depth === 0){ end = i; break; } }
}
if (end < 0){ console.error('mat-key-guard: MAT 字面量括号不闭合'); process.exit(1); }
const literal = matSrc.slice(litStart, end);

/* 只认顶层键：`  key: …` —— 用缩进两格 + 不以 // 开头筛，避免把注释里的 `xx: ` 当键 */
const literalKeys = new Set();
for (const line of literal.split('\n')){
  const m = line.match(/^\s{2}([A-Za-z_$][\w$]*)\s*:/);
  if (m) literalKeys.add(m[1]);
}
if (literalKeys.size < 40){
  console.error(`mat-key-guard: 只解析到 ${literalKeys.size} 个键，解析规则可能已与源码格式脱节`);
  process.exit(1);
}

/* ── ② 全 src 的 MAT.<键> 引用 ── */
const refs = new Map();          // key -> Set(file)
for (const f of files){
  const src = read(f);
  /* 去掉行注释，避免把注释里的 `MAT.xxx` 当引用 */
  const code = src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1');
  for (const m of code.matchAll(/\bMAT\.([A-Za-z_$][\w$]*)/g)){
    if (!refs.has(m[1])) refs.set(m[1], new Set());
    refs.get(m[1]).add(f);
  }
}

/* ── ③ 静态可判定的赋值：`MAT.x =` / `Object.assign(MAT,` ── */
const assigned = new Set();
let hasAssignAll = false;
for (const f of files){
  const src = read(f);
  for (const m of src.matchAll(/\bMAT\.([A-Za-z_$][\w$]*)\s*=(?!=)/g)) assigned.add(m[1]);
  if (/Object\.assign\(\s*MAT\b/.test(src)) hasAssignAll = true;
}

/* ── 判定 ── */
const problems = [];
for (const [key, where] of [...refs].sort()){
  if (literalKeys.has(key)) continue;
  if (assigned.has(key)) continue;
  if (DYNAMIC_KEYS.has(key)) continue;
  problems.push(`MAT.${key} 被引用但未定义 —— ${[...where].join(', ')}`);
}

/* 白名单不能过期：登记了却查不到 `MAT.x =` 的，说明源码已经不这么写了 */
const staleDynamic = [];
for (const k of DYNAMIC_KEYS){
  if (!assigned.has(k) && !literalKeys.has(k)) staleDynamic.push(k);
}

const total = refs.size;
if (problems.length || staleDynamic.length){
  for (const p of problems) console.error('  ✗ ' + p);
  for (const k of staleDynamic) console.error(`  ✗ 白名单 \`${k}\` 已无对应赋值（清单过期，删掉它或修正源码）`);
  if (hasAssignAll) console.error('  （注意：存在 Object.assign(MAT, …)，动态键清单可能需同步）');
  console.error(`[mat-key-guard] FAILED（${problems.length} 处未定义 + ${staleDynamic.length} 处过期白名单）`);
  process.exit(1);
}

console.log(`[mat-key-guard] ALL PASS（MAT 字面量 ${literalKeys.size} 键 + 动态 ${DYNAMIC_KEYS.size} 键；扫描 ${total} 个被引用的键、${files.length} 个模块）`);
