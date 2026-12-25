// __garden 接口面一致性门禁（纯 node / 读文本 / <0.3s / 2026-12-12 · 复核补）
//
// ── 为什么要有这一门 ──────────────────────────────────────────────────────
// `window.__garden` 是**门禁与诊断的唯一驱动面**（140 道浏览器门全靠它）。
// 它的问题不是"会坏"，而是"坏了没人知道"：
//
//   探针里写 `window.__garden.foo()`，而 foo 早已改名/删掉 ⇒ 运行时是 `undefined`，
//   调用它抛 TypeError 还算好的；**更常见的是只读一个值**：
//       const st = await page.evaluate(() => ({ hook: typeof window.__garden.sharePostcardImage === 'function' }));
//       check('…', st.hook);          // ← 想断言，却忘了断言
//   于是这个读数永远是 undefined，断言永远"没接上"，而门禁**全绿**。
//   本仓已经踩到过：camera-reach-guard 读 `__garden.CAM_MIN_DIST`（从未存在，
//   真正的入口是 `__garden.camMinDist()`）、postcard-take-guard 读
//   `__garden.sharePostcardImage`（真正的入口是 `HOOKS.sharePostcardImage`，没上接口面）。
//   两处都算出了值、都没用上 —— 谁也没发现，因为没有任何东西比对过"接口面清单"。
//
// 同类问题在"未来扩展"维度上最贵：新写门禁的人照着老探针抄一行 `__garden.xxx`，
// 抄来的是死引用，新门禁从此天生瞎。
//
// ── 判据 ────────────────────────────────────────────────────────────────
//   G1 `src/11-loop.js` 的 `__GARDEN_FULL = {…}` 能解析出键（≥150 个，防解析退化）
//   G2 每个探针里 `__garden.<key>` / `__garden['<key>']` 的 key 都在接口面清单里
//      （清单 = __GARDEN_FULL 顶层键 ∪ 08-assemble 启动后补挂的键）
//   G3 自检：往一个探针里注入 `__garden.noSuchThing`，G2 必须报红（判据有牙）
//   G4 死引用计数必须是 0（G2 的汇总，单独报一条便于看门禁尾行）
//
// ⚠️ 量具边界（两条，都踩过）：
//   ① **只认直接引用**。`const G = window.__garden; G.foo` 这种别名不扫 ——
//      同一个短名（g / G / x）在同一文件里会被 `page.evaluate` 的回调作用域遮住，
//      全文正则必然误报。别名漏扫的代价是"少抓几条"，误报的代价是"门禁不可信"，后者更贵。
//   ② **只比键名，不比类型**。`__garden.camMinDist` 是函数、`__garden.ENV` 是对象，
//      这层由各门自己断言；本门只管"这个名字还存不存在"。
//
// 用法: node probe/garden-surface-guard.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');

const results = [];
const check = (name, ok, detail = '') => {
  results.push({ name, ok: !!ok });
  console.log(`  ${ok ? '✓' : '✗'} ${name}${detail ? ' — ' + detail : ''}`);
};

/* ── 剥注释（注释里的 `__garden.xxx` 是**叙述**不是引用）──
   ⚠️ 必须**带字符串感知**逐字符扫，不能用正则：
   第一版只剥了「整行以 // 开头」的注释，行内注释（`koiGroup, // 批次 #27…`）留在原地，
   而注释里的括号/逗号照样参与深度计数 ⇒ 花括号配对与顶层逗号全被带偏，
   __GARDEN_FULL 明明写着 `WIND` 也解析不出来（实测漏了 6 个键、误报 24 处）。
   字符串感知同时保护 `'http://…'` 这类真 `//` 不被当注释。 */
export function stripComments(text){
  const s = String(text);
  let out = '';
  let i = 0;
  let quote = null;            // 当前所处的引号：' " `
  while (i < s.length){
    const c = s[i], n = s[i + 1];
    if (quote){
      out += c;
      if (c === '\\'){ out += n ?? ''; i += 2; continue; }   // 转义，跳过下一个字符
      if (c === quote) quote = null;
      i++;
      continue;
    }
    if (c === '/' && n === '/'){                              // 行注释
      while (i < s.length && s[i] !== '\n') i++;
      continue;                                               // 换行本身留着
    }
    if (c === '/' && n === '*'){                              // 块注释
      i += 2;
      while (i < s.length && !(s[i] === '*' && s[i + 1] === '/')) i++;
      i += 2;
      continue;
    }
    if (c === "'" || c === '"' || c === '`'){ quote = c; out += c; i++; continue; }
    out += c;
    i++;
  }
  return out;
}


/* ── 批一百零四：__GARDEN_FULL 已自 11-loop 搬入 11m-garden-full.js，按三段对象合并解析 ── */
export function parseGardenKeysParts(src){
  const code = stripComments(src);
  const keys = [];
  // 找每个 "function _gardenPart" 后的第一个 "{"
  for (const m of code.matchAll(/function _gardenPart[A-Za-z]*\(/g)){
    const start = m.index;
    const open = code.indexOf('{', start);
    if (open < 0) continue;
    // find the 'return {' after open
    const ret = code.indexOf('return {', open);
    if (ret < 0) continue;
    const brace = code.indexOf('{', ret);
    let depth = 0, close = -1;
    for (let i = brace; i < code.length; i++){
      const c = code[i];
      if (c === '{') depth++;
      else if (c === '}'){ depth--; if (depth === 0){ close = i; break; } }
    }
    if (close < 0) throw new Error('_gardenPart 的花括号没配上');
    const body = code.slice(brace + 1, close);
    const entries = [];
    let cur = '', d = 0;
    for (const c of body){
      if ('([{'.includes(c)) d++;
      else if (')]}'.includes(c)) d--;
      if (c === ',' && d === 0){ entries.push(cur); cur = ''; } else cur += c;
    }
    if (cur.trim()) entries.push(cur);
    for (const e of entries){
      const t = e.trim();
      if (!t) continue;
      const mm = t.match(/^([A-Za-z_$][\w$]*)\s*:/) || t.match(/^([A-Za-z_$][\w$]*)$/);
      if (mm) keys.push(mm[1]);
    }
  }
  return keys;
}

/* ── 从 `const __GARDEN_FULL = { … }` 里取顶层键 ──
   必须按**花括号深度**配对，不能正则到第一个 `}`：对象里嵌着回调、内联对象、
   模板字符串里的 `}`，正则一定会切错。 */
export function parseGardenKeys(src){
  const code = stripComments(src);
  const start = code.indexOf('const __GARDEN_FULL');
  if (start < 0) throw new Error('没找到 __GARDEN_FULL 定义（改名了？本门的解析前提失效）');
  const open = code.indexOf('{', start);
  let depth = 0, close = -1;
  for (let i = open; i < code.length; i++){
    const c = code[i];
    if (c === '{') depth++;
    else if (c === '}'){ depth--; if (depth === 0){ close = i; break; } }
  }
  if (close < 0) throw new Error('__GARDEN_FULL 的花括号没配上');

  /* 按顶层逗号切条目（同样看括号深度，箭头函数体里的逗号不算分隔符） */
  const body = code.slice(open + 1, close);
  const entries = [];
  let cur = '', d = 0;
  for (const c of body){
    if ('([{'.includes(c)) d++;
    else if (')]}'.includes(c)) d--;
    if (c === ',' && d === 0){ entries.push(cur); cur = ''; } else cur += c;
  }
  if (cur.trim()) entries.push(cur);

  const keys = [];
  for (const e of entries){
    const t = e.trim();
    if (!t) continue;
    /* `name:` / `name: value` / 简写 `name` */
    const m = t.match(/^([A-Za-z_$][\w$]*)\s*:/) || t.match(/^([A-Za-z_$][\w$]*)$/);
    if (m) keys.push(m[1]);
  }
  return keys;
}

/* ── 启动后补挂的键：`window.__garden.X = …`（08-assemble 在 bootDone 里挂）──
   这些键不在字面量里，但**确实存在**，必须算进清单，否则会被误报。 */
export function parseLateKeys(sources){
  const late = new Set();
  for (const text of Object.values(sources)){
    for (const m of stripComments(text).matchAll(/window\.__garden\.([A-Za-z_$][\w$]*)\s*=(?!=)/g)){
      late.add(m[1]);
    }
  }
  return late;
}

/* ── 扫一个探针里的直接引用 ── */
export function scanProbeRefs(text){
  const code = stripComments(text);
  const refs = new Set();
  for (const m of code.matchAll(/__garden\??\.([A-Za-z_$][\w$]*)/g)) refs.add(m[1]);
  for (const m of code.matchAll(/__garden\??\[\s*['"]([A-Za-z_$][\w$]*)['"]\s*\]/g)) refs.add(m[1]);
  return refs;
}

/* ── 主流程 ── */
const loopSrc = read('src/11-loop.js');
const assembleSrc = read('src/08-assemble.js');
/* 批一百零四：__GARDEN_FULL 的构造搬进 11m-garden-full.js（三段 _gardenPart 合并），从该卷解析接口面 */
const fullSrc = read('src/11m-garden-full.js');
const surface = new Set(parseGardenKeysParts(fullSrc));
const late = parseLateKeys({ 'src/08-assemble.js': assembleSrc });
for (const k of late) surface.add(k);

check('G1 __GARDEN_FULL 解析出接口面（≥150 键）', surface.size >= 150,
  `${surface.size} 键（其中启动后补挂 ${late.size} 个：${[...late].join(', ') || '无'}）`);

const probeDir = path.join(ROOT, 'probe');
const probes = fs.readdirSync(probeDir).filter(f => f.endsWith('.mjs')).sort();
const dead = [];
let refCount = 0;
const SELF = 'garden-surface-guard.mjs';   // 本文件 G3 自检里写着一个**故意不存在**的键名，跳过自扫
for (const f of probes){
  if (f === SELF) continue;
  const refs = scanProbeRefs(fs.readFileSync(path.join(probeDir, f), 'utf8'));
  refCount += refs.size;
  const missing = [...refs].filter(k => !surface.has(k)).sort();
  if (missing.length) dead.push({ file: 'probe/' + f, keys: missing });
}
const deadTotal = dead.reduce((n, d) => n + d.keys.length, 0);

check('G2 探针引用的 __garden 键都在接口面上', deadTotal === 0,
  deadTotal ? dead.map(d => `${d.file}: ${d.keys.join(', ')}`).join('；')
            : `${probes.length} 个探针 / ${refCount} 个不同键，零死引用`);

/* ── G3 自检：注入一个不存在的键，G2 的判据必须咬住 ── */
{
  const fake = scanProbeRefs('const a = window.__garden.noSuchThing; window.__garden.ENV;');
  const caught = [...fake].filter(k => !surface.has(k));
  check('G3 自检：注入 `__garden.noSuchThing` ⇒ G2 必须报红',
    caught.length === 1 && caught[0] === 'noSuchThing',
    caught.length === 1 ? '报红 ✓ 有牙' : `**没抓到（抓到 ${JSON.stringify(caught)}），判据失效**`);
}

check('G4 死引用总数为 0', deadTotal === 0, deadTotal ? `${deadTotal} 处` : '零处');

const failed = results.filter(r => !r.ok).length;
if (failed){
  console.log(`\n✗ FAILED — ${failed}/${results.length} 项不通过`);
  process.exit(1);
}
console.log(`\n✓ ALL PASS — ${results.length} 项`);
