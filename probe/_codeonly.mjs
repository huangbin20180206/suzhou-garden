// 静态门禁共用的「语法判定」：什么算代码、什么算"引用了一个名字"、谁是顶层声明、谁是局部绑定。
//
// 为什么要单独一个文件：拆模块工具（_extract-section.mjs）与 import 审计（import-audit.mjs）
// 都要问同一批问题。两边各写一份必然分叉，而分叉的后果是同一处代码在两个门禁里得到相反的结论。
//
// ── 三类假红全部实测踩过（假红比漏报更坏：它会让人跑去给一个本来就不该 import 的名字加 import）──
//   ① 注释：给 00-config.js 写一句说明，里面出现裸的 `MAT` → 判「用到 MAT 但没 import」
//   ② GLSL 模板串：01-materials.js 的 shader 里写着 `float gust = ...`，
//      而 2b-wind.js 恰好导出了同名 JS 变量 `gust` → 判「用到 gust 但没 import」
//   ③ 属性访问 / 对象字面量的键：抽出 09-lights.js 后，00-config.js 里的 `CFG.sun` 与
//      `sun: {...}` 被判「用到 sun 但没 import」—— 一次炸出 9 条同型假红，
//      而它们指向的是一个**根本不该存在**的 import。
// 对应三道处理：codeOnly / codeOnly / stripObjKeys + 跳过 `.` 前缀。

/* ── ① 挖掉注释与字符串字面文本，保留模板串里的 ${...}（那是真代码） ── */
/* 2026-12-02 · 质量体检 E-05：import-audit 约 80~97s，CPU 剖析 84s 花在本函数 ——
   同一份源码被 occ() 按"名字 × 模块"反复涂白上千次。函数是纯的（同输入同输出、返回不可变字符串），
   按源码全文做记忆化，结果逐字节相同。上限 256 份防止长跑工具无限涨内存。 */
const _codeOnlyMemo = new Map();
export function codeOnly(src){
  const hit = _codeOnlyMemo.get(src);
  if (hit !== undefined) return hit;
  const r = codeOnlyRaw(src);
  if (_codeOnlyMemo.size >= 256) _codeOnlyMemo.delete(_codeOnlyMemo.keys().next().value);
  _codeOnlyMemo.set(src, r);
  return r;
}
function codeOnlyRaw(src){
  const out = src.split('');
  const blank = (i, j) => { for (let k = i; k < j; k++) if (out[k] !== '\n') out[k] = ' '; };
  let i = 0;
  while (i < src.length){
    const c = src[i], n = src[i + 1];
    if (c === '/' && n === '/'){ let j = src.indexOf('\n', i); if (j < 0) j = src.length; blank(i, j); i = j; continue; }
    if (c === '/' && n === '*'){ let j = src.indexOf('*/', i + 2); j = j < 0 ? src.length : j + 2; blank(i, j); i = j; continue; }
    if (c === '"' || c === "'"){
      let j = i + 1;
      while (j < src.length && src[j] !== c){ if (src[j] === '\\') j++; j++; }
      blank(i + 1, j); i = j + 1; continue;
    }
    if (c === '`'){
      let j = i + 1;
      while (j < src.length){
        if (src[j] === '\\'){ j += 2; continue; }
        if (src[j] === '`') break;
        if (src[j] === '$' && src[j + 1] === '{'){          // 跳过整个插值表达式（它是真代码）
          let d = 1, k = j + 2;
          while (k < src.length && d > 0){
            if (src[k] === '{') d++; else if (src[k] === '}') d--;
            k++;
          }
          j = k; continue;
        }
        j++;
      }
      /* 逐段保留 ${...}：把模板串里的字面文本挖空 */
      const inner = src.slice(i + 1, j);
      let out2 = '', p = 0;
      while (p < inner.length){
        const s = inner.indexOf('${', p);
        if (s < 0){ out2 += ' '.repeat(inner.length - p); break; }
        const close = inner.indexOf('}', s);
        out2 += ' '.repeat(s - p) + inner.slice(s, close + 1);
        p = close + 1;
      }
      out.splice(i + 1, inner.length, ...out2.split(''));
      i = j + 1; continue;
    }
    i++;
  }
  return out.join('');
}

/* ── ③ 去掉对象字面量的**键**（保留值）；`{ sun }` 这种简写不算键，会留下 ── */
export function stripObjKeys(code){
  return String(code).replace(/([{,]\s*)[A-Za-z_$][\w$]*(\s*:)/g, '$1$2');
}

const IDENT_RE = /(?<![\w$])[A-Za-z_$][\w$]*(?![\w$])/g;
/* ⚠️ 标识符边界不能用 `\b`：`$` 是标识符允许的字符但**不是词字符**，
   于是 `\b\$解码器\b` 永远匹配不到（前面是空格时 `\b` 不成立）—— 实测就是这样漏掉了
   src 里对 index.html 内联 `$解码器` 的引用（那处 ReferenceError 被 Promise 吞掉，
   三类 GLB 资产静默挂不上）。改用 lookbehind/lookahead 判标识符字符。 */
const identBoundary = name => '(?<![\\w$])' + name.replace(/\$/g, '\\$') + '(?![\\w$])';
/* 名字是否被真正引用：跳过属性访问（`a.b` 里的 b 不是自由变量）。
   前缀空白也要往前吃掉 —— `CFG . sun` 同样不是引用。 */
function referencedAt(s, index){
  let k = index - 1;
  while (k >= 0 && (s[k] === ' ' || s[k] === '\t')) k--;
  return !(k >= 0 && s[k] === '.');
}
export function identsOf(src){
  const s = stripObjKeys(src);
  const out = new Set();
  for (const m of s.matchAll(IDENT_RE)) if (referencedAt(s, m.index)) out.add(m[0]);
  return out;
}
export function referencesName(code, name){
  const s = stripObjKeys(code);
  const re = new RegExp(identBoundary(name), 'g');
  for (const m of s.matchAll(re)) if (referencedAt(s, m.index)) return true;
  return false;
}

export const DECL_RE = /^(?:export\s+)?(?:async\s+)?(const|let|var|function|class)\s+([A-Za-z_$][\w$]*)/;
/* 2026-12-18 硬化批十六：一行多声明的顶层导出/声明（`export const A = 1, B = 2;`）—— 旧实现只收第一个名字，
   拆文件后 14a-props-craft.js 的 `export const BUCKET_R = 0.095, BUCKET_H = 0.20;` 让 BUCKET_H 被判成
   「别的模块导出、这里没 import」。这里按**顶层**逗号（圆/方/花括号与字符串、模板字面量内部的逗号不切）
   把同行其余 `name =` 形态的声明名也收进来，每条仍带同一行号与 kind。（localBindings 早就有逗号多声明处理。） */
function topLevelDeclNames(line){
  const out = []; let depth = 0, cur = '', i = 0;
  const push = () => { const m = cur.match(/^\s*([A-Za-z_$][\w$]*)\s*=/); if (m) out.push(m[1]); cur = ''; };
  while (i < line.length){
    const ch = line[i];
    if (ch === '"' || ch === "'" || ch === '`'){
      const q = ch; cur += ch; i++;
      while (i < line.length && line[i] !== q){ if (line[i] === '\\'){ cur += line[i] + (line[i + 1] || ''); i += 2; continue; } cur += line[i]; i++; }
      if (i < line.length){ cur += line[i]; i++; }
      continue;
    }
    if (ch === '(' || ch === '[' || ch === '{') depth++;
    else if (ch === ')' || ch === ']' || ch === '}') depth--;
    if (ch === ',' && depth === 0){ push(); i++; continue; }
    cur += ch; i++;
  }
  push();
  return out;
}
export function topLevelDecls(src){
  const lines = Array.isArray(src) ? src : String(src).split('\n');
  const out = [];
  lines.forEach((l, i) => {
    const r = l.match(DECL_RE);
    if (!r) return;
    out.push({ name: r[2], kind: r[1], idx: i });
    if (r[1] !== 'const' && r[1] !== 'let' && r[1] !== 'var') return;   // 函数/类声明没有逗号多名形态
    const restText = l.slice(r[0].length);            // 第一声明名之后的部分（已越过 `export const Name`）
    if (!/,/.test(restText)) return;
    const names = topLevelDeclNames('X = ' + restText);   // 借第一段占位，取同行的后续声明名
    for (const nm of names.slice(1)) out.push({ name: nm, kind: r[1], idx: i });
  });
  return out;
}
/* 某个下标处**最内层**的 `{...}` 块（对象字面量也算进去 —— 保守但安全）。找不到返回 null。
   依赖 codeOnly 保长（挖空注释/字符串时用空格顶位、模板串按长度对齐），故下标与源码一致。 */
export function enclosingBlock(code, index){
  let depth = 0, start = -1;
  for (let i = index; i >= 0; i--){
    if (code[i] === '}') depth++;
    else if (code[i] === '{'){ if (depth === 0){ start = i; break; } depth--; }
  }
  if (start < 0) return null;
  let d = 0;
  for (let j = start; j < code.length; j++){
    if (code[j] === '{') d++;
    else if (code[j] === '}'){ d--; if (d === 0) return [start, j]; }
  }
  return null;
}

/* 名字的引用是否**全部**被某个"可能声明它的作用域块"罩住。
   ⚠️ 旧实现（"文件里出现过同名局部声明"就放行）是危险的假阴性：
   06-vegetation.js 里一句 `const rr = r1 - r2;`（函数内的半径差）给全模块几百处
   `rr(a,b)` 背了书 → 漏掉 `rr` 的 import → 页面加载即 `rr is not defined`。
   现改为"最小覆盖"：取每个引用点最内层的块，逐个挖空后看是否还有引用残留；
   全被罩住才允许豁免，否则照判缺 import。
   函数形参也走同一路：形参所在下标向外找 `{` 命中的正是函数体。 */
export function shadowCoversAll(code, name){
  const re = new RegExp(identBoundary(name), 'g');
  const cands = [];
  for (const m of code.matchAll(re)){
    const b = enclosingBlock(code, m.index);
    if (b) cands.push(b);
  }
  for (const [s, e] of cands){
    const masked = code.slice(0, s) + ' '.repeat(e - s + 1) + code.slice(e + 1);
    if (!referencesName(masked, name)) return true;
  }
  return false;
}

/* 切片/文件内**任意层级**的局部绑定（含函数参数与解构模式）。
   只收顶层声明的话，函数体里的 const 与形参全会被当成"查无此人"，
   噪声一大，真正要看的那一行就淹了 —— 更坏的是会把它报成"缺 import"。 */
export function localBindings(src){
  const s = new Set();
  const add = txt => { for (const m of String(txt).matchAll(/[A-Za-z_$][\w$]*/g)) s.add(m[0]); };
  for (const m of src.matchAll(/\b(?:const|let|var)\s+([A-Za-z_$][\w$]*)/g)) s.add(m[1]);
  /* 逗号多声明（2026-12-09 · polish15 修假红）：`let lastPhase = null, actorVisit = null;`
     上面那条正则只收**第一个**名字，逗号后面的 actorVisit 既不在 top 也不在 loc ⇒
     11c-ux 被判"用了 actorVisit（16-actors 导出）但没 import"，而它其实是本地变量
     （从动态 `import('./16-actors.js')` 拿到函数后赋进去的）。
     只认 `名字 =` 形态，避开 `f(a, b)` 这类调用实参被误收。 */
  for (const m of src.matchAll(/\b(?:const|let|var)\s+([^\n;]*)/g)){
    for (const d of m[1].matchAll(/(?:^|,)\s*([A-Za-z_$][\w$]*)\s*=/g)) s.add(d[1]);
  }
  for (const m of src.matchAll(/\b(?:const|let|var)\s*\{([^}]*)\}/g)) add(m[1]);
  for (const m of src.matchAll(/\b(?:const|let|var)\s*\[([^\]]*)\]/g)) add(m[1]);
  for (const m of src.matchAll(/\bcatch\s*\(\s*([A-Za-z_$][\w$]*)/g)) s.add(m[1]);
  /* 嵌套函数声明名（2026-11-28 · polish3 拆 11e-postcard：工厂体内的 `function seasonsLayout(){}` 与
     11-loop 的同名导出包装同名）。仍只在 shadowCoversAll 真罩住全部引用时才豁免 ⇒ 顶层裸用照判缺 import。 */
  for (const m of src.matchAll(/\bfunction\s+([A-Za-z_$][\w$]*)\s*\(/g)) s.add(m[1]);
  for (const m of src.matchAll(/\bfunction\s+[A-Za-z_$]*\s*\(([^()]*)\)/g)) add(m[1]);
  for (const m of src.matchAll(/\(([^()]*)\)\s*=>/g)) add(m[1]);
  for (const m of src.matchAll(/(?:^|[\s,(=])([A-Za-z_$][\w$]*)\s*=>/g)) s.add(m[1]);
  return s;
}
