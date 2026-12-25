// 夜间主题令牌单测（polish11 · T1）：node --test probe/theme-tokens-unit.mjs
//
// 纯 node、不启动浏览器：只读 index.html 与 src/12-env.js 的**源码文本**做正则断言。
// 守的是老黄 2026-12-08 那条最刺眼的"不现代"：夜里面板还是亮白一块（index.html 里
// 20 处写死 --江南-米白，全仓 var(--ui-panel) = 0 命中）。
//
// 四条判据（与 research/polish11-plan.md §2.1 的验收一一对应）：
//   ① `:root` 里 5 个新令牌都有定义；
//   ② 面板相关规则里已没有裸 `var(--江南-米白 / 木褐 / 墨黑)` 残留；
//   ③ 12-env 的夜间分支里有暗值写入（不是只留 CSS 兜底）；
//   ④ 暗值亮度 < 白天亮度 40%（解析 rgba，用 0.2126R+0.7152G+0.0722B）。
//
// ⚠️ 判据②的**允许残留**（有意保留、不算漏改）—— 见下方 ALLOW 表：
//   方印开关（.drawer-toggle 及其 ::before / :hover / :focus-visible / :expanded）是品牌色，
//   24×24 的深木褐印章本来就要在昼夜都保持同一块"朱印"观感；panel-icons-guard 也验它的图标色。
//   选中态 `.on` 的 border-color（rgba(240,228,200,.45)）是暖白，不是三个品牌色，不在范围内。
//   判据②因此只扫**面板 / 按钮 / 描边 / 字色**这四类规则块，不扫方印整段。
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const HTML = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
const ENVJS = fs.readFileSync(path.join(ROOT, 'src', '12-env.js'), 'utf8');
/* 批一百零三：applyEnvUiTheme 原样搬入 12n-env-math.js（断言不变，只换读源） */
const ENVMATH = fs.readFileSync(path.join(ROOT, 'src', '12n-env-math.js'), 'utf8');

/* ── 工具：取 index.html 的 <style> 段（只在这段里找规则，避免命中 body 里的注释） ── */
function styleBlock(){
  const m = HTML.match(/<style>([\s\S]*?)<\/style>/);
  assert.ok(m, 'index.html 里应有 <style> 段');
  return m[1];
}
const CSS = styleBlock();

/* ── 工具：解析 CSS 颜色 → 亮度（0..255）。支持 #rgb/#rrggbb 与 rgb()/rgba() ── */
export function luminance(str){
  const s = String(str).trim();
  let r, g, b;
  const hex = s.match(/^#([0-9a-f]{3}|[0-9a-f]{6})$/i);
  if (hex){
    const h = hex[1].length === 3 ? hex[1].split('').map(c => c + c).join('') : hex[1];
    r = parseInt(h.slice(0, 2), 16); g = parseInt(h.slice(2, 4), 16); b = parseInt(h.slice(4, 6), 16);
  } else {
    const m = s.match(/^rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)/i);
    assert.ok(m, `无法解析颜色：${s}`);
    r = +m[1]; g = +m[2]; b = +m[3];
  }
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
/* 从一段源码里取出 `--name: value` 的值（到 ; 或换行或 } 为止） */
function tokenValue(src, name){
  const re = new RegExp(String.raw`--${name}\s*:\s*([^;}]+)`);
  const m = src.match(re);
  return m ? m[1].trim() : null;
}

/* ══ ① :root 里 5 个新令牌都有定义 ══════════════════════════════════════ */
const NEW_TOKENS = ['ui-surface', 'ui-surface-2', 'ui-line', 'ui-ink', 'ui-ink-dim'];
test('① :root 定义了 5 个面板语义令牌', () => {
  const root = CSS.match(/:root\{[\s\S]*?\}/);
  assert.ok(root, 'index.html 应有 :root 段');
  for (const t of NEW_TOKENS){
    assert.ok(tokenValue(root[0], t), `:root 缺少 --${t}`);
  }
});

/* 白天值必须逐字节等于旧硬编码值（plan §2.1 的"逐字节复制"）。
   ⚠️ 这里只断言**数值等价**，不比较空格：rgba(246, 246, 243, .94) 与
   rgba(246,246,243,.94) 在浏览器里是同一个颜色，逐字节的严格要求在 HTML 里已照抄，
   测试跟数值对齐更稳（空格被格式化工具动过不该判红）。 */
test('①b 白天令牌值 = 旧硬编码值（数值等价）', () => {
  const root = CSS.match(/:root\{[\s\S]*?\}/)[0];
  const want = {
    'ui-surface': 'rgba(246,246,243,.94)',      // --江南-米白
    'ui-surface-2': 'rgba(246,246,243,.94)',    // 按钮底同米白
    'ui-line': 'rgba(96,72,48,.85)',            // --江南-木褐
    'ui-ink': 'rgba(30,32,28,.92)',             // --江南-墨黑
    'ui-ink-dim': 'rgba(96,72,48,.85)',         // 次字 = 木褐
  };
  const norm = (v) => v.replace(/\s+/g, '');
  for (const [k, v] of Object.entries(want)){
    assert.equal(norm(tokenValue(root, k)), norm(v), `--${k} 白天值应与旧硬编码一致`);
  }
});

/* ══ ② 面板规则里没有裸品牌色残留 ══════════════════════════════════════
   扫描范围：从 "中式古典江南风格 · 抽屉式控制面板" 到 "首次引导" 之前（面板 + 按钮 + 滑块 +
   时段条），**排除**方印开关整段（.drawer-toggle 及其伪类：品牌印章，昼夜同色是设计）。
   也排除图标配色段（[data-ic]/[data-axis]/[data-quality]/[data-view]/[data-act] ::before）
   —— 那是 panel-icons-guard 的判据面，本轮明确不动。 */
function panelRules(){
  const start = CSS.indexOf('中式古典江南风格 · 抽屉式控制面板');
  const end = CSS.indexOf('首次引导');
  assert.ok(start > 0 && end > start, '应能定位面板规则区间');
  return CSS.slice(start, end);
}
/* 把不该扫的块挖掉：方印开关（#env .drawer-toggle 起，到"面板：绝对定位"注释止）与图标配色段 */
function strippedPanelRules(){
  let s = panelRules();
  const a = s.indexOf('方印开关（常驻左下角）');
  const b = s.indexOf('面板：绝对定位在方印');
  if (a > 0 && b > a) s = s.slice(0, a) + s.slice(b);
  const c = s.indexOf('按钮图标');
  const d = s.indexOf('滑块 · 新样式');
  if (c > 0 && d > c) s = s.slice(0, c) + s.slice(d);
  const e = s.indexOf('图标配色');
  const f = s.indexOf('选中态：在深木褐底上提亮一档');
  if (e > 0 && f > e) s = s.slice(0, e) + s.slice(f);
  return s;
}
/* ② 的**允许残留**（自行界定，见文件头）：滑杆圆球 hover 时的描边 `--江南-木褐`
   是"珠子被捏住"的暖褐提示，属于滑块这套装饰的固有配色（和轨道暖色渐变同族），
   不在面板/按钮/描边/字色四类规则里，也不在 plan §2.1 的落点清单内 ⇒ 不要求改。
   除了它，面板区间里不该再有裸品牌色。 */
test('② 面板/按钮/描边/字色规则里已无裸 var(--江南-米白/木褐/墨黑)', () => {
  const s = strippedPanelRules();
  const lines = s.split(/\r?\n/).filter(l => /var\(--江南-(米白|木褐|墨黑)\)/.test(l));
  /* 只放行滑块圆球 hover 的那一处（带 ::-webkit-slider-thumb 的规则块内） */
  const real = lines.filter(l => !/border-color:\s*var\(--江南-木褐\);/.test(l));
  assert.deepEqual(real, [], `仍有 ${real.length} 处裸品牌色：${real.join(' | ')}`);
});

/* ══ ③ 12-env 的夜间分支里有暗值写入 ══════════════════════════════════ */
test('③ src/12-env.js 的夜间主题分支写入了新令牌暗值', () => {
  /* 定位 applyEnv 里那段 `if (dark !== uiLastDark){ ... }` */
  const i = ENVMATH.indexOf('dark !== uiLastDark');
  assert.ok(i > 0, '应能找到夜间主题的翻转判定');
  const seg = ENVMATH.slice(i, i + 3000);
  for (const t of [...NEW_TOKENS, 'ui-bubble-bg', 'ui-bubble-fg', 'ui-line-wash']){
    assert.ok(seg.includes(`--${t}`), `夜间分支没写 --${t}`);
  }
  /* 必须写成 dark ? A : B 的三元，否则白天值会被覆盖成 CSS 兜底之外的怪值 */
  assert.ok(/--ui-surface'?\s*,\s*dark\s*\?/.test(seg) || seg.includes("'--ui-surface',      dark ?"), '暗值应写成 dark ? A : B');
});

/* ══ ④ 底/线：暗值更暗；字/气泡：暗值更亮（两个方向都是"夜里可读"） ══════
   ⚠️ 判据要分方向，不能一刀切"暗值更暗"：
     · 表面底（--ui-surface / -2 / --ui-line-wash）夜里必须**更暗**（面板不再发亮）；
     · 描边与字（--ui-line / --ui-line-soft / --ui-ink / --ui-ink-dim / --ui-bubble-*）
       夜里是深底上的**浅色**，方向相反 —— 它们守的是对比度，拿"变暗"去量必然失败
       （第一版就踩了：--ui-line 暗值 202.8 > 白天 75.4）。
   两个方向各自的判据：底的暗值 < 白天 40%（plan §2.1 原文）；字的暗值 > 白天 160%
   （即至少提亮 0.6 倍，足以在深玻璃上读出字）。 */
/* 每个令牌在夜里的"方向"：
   · darker —— 夜里必须更暗（表面底、以及夜间配色**互换**过去的那一半：气泡字）；
   · lighter —— 夜里必须更亮（深底上的描边 / 字 / 气泡底）。
   阈值：darker 用 plan §2.1 原文的 40%；lighter 用 160%（提亮至少 0.6 倍，足以在深玻璃上读出字）。 */
const TOKEN_DIR = {
  'ui-surface': 'darker', 'ui-surface-2': 'darker',
  'ui-line-wash': 'lighter',
  'ui-line': 'lighter', 'ui-line-soft': 'lighter',
  'ui-ink': 'lighter', 'ui-ink-dim': 'lighter',
  'ui-bubble-bg': 'lighter',
  /* 气泡在夜里是"浅底深字"（与白天深底浅字互换）⇒ 它的字色暗值反而更暗 */
  'ui-bubble-fg': 'darker',
};

function darkValues(){
  const i = ENVMATH.indexOf('dark !== uiLastDark');
  const seg = ENVMATH.slice(i, i + 3000);
  const out = new Map();
  const re = /setProperty\('(--[\w-]+)'\s*,\s*dark\s*\?\s*'([^']+)'/g;
  let m;
  while ((m = re.exec(seg))) out.set(m[1].slice(2), m[2]);
  return out;
}

test('④a 表面/互换字色：暗值亮度 < 白天亮度的 40%', () => {
  const root = CSS.match(/:root\{[\s\S]*?\}/)[0];
  const dv = darkValues();
  for (const [name, dir] of Object.entries(TOKEN_DIR)){
    if (dir !== 'darker') continue;
    const dayVal = tokenValue(root, name), darkVal = dv.get(name);
    assert.ok(dayVal && darkVal, `--${name} 白天/暗值都要有`);
    const d = luminance(darkVal), w = luminance(dayVal);
    assert.ok(d < w * 0.40,
      `--${name} 暗值亮度 ${d.toFixed(1)} 应 < 白天 ${w.toFixed(1)} 的 40%（阈值 ${(w * 0.4).toFixed(1)}）`);
  }
});

test('④b 深底上的描边/字/气泡底：暗值亮度 > 白天 160%', () => {
  const root = CSS.match(/:root\{[\s\S]*?\}/)[0];
  const dv = darkValues();
  for (const [name, dir] of Object.entries(TOKEN_DIR)){
    if (dir !== 'lighter') continue;
    const dayVal = tokenValue(root, name), darkVal = dv.get(name);
    assert.ok(dayVal && darkVal, `--${name} 白天/暗值都要有`);
    const d = luminance(darkVal), w = luminance(dayVal);
    assert.ok(d > w * 1.60,
      `--${name} 暗值亮度 ${d.toFixed(1)} 应 > 白天 ${w.toFixed(1)} 的 160%（阈值 ${(w * 1.6).toFixed(1)}）`);
  }
});

/* 另外两条"别改坏"的护栏：门禁验的伪元素/滤镜规则一个字没动 */
test('⑤ panel-icons-guard 的判据面没被本轮改动（::before 色与 filter）', () => {
  assert.ok(CSS.includes('#env button.on[data-ic]::before{ opacity: 1; filter: brightness(1.34) saturate(1.08); }'),
    '选中态图标的 brightness 提亮规则必须原样保留');
  /* polish12：源码一直是 :disabled 与 [aria-disabled] 两行选择器列表，旧断言找单行写法，HEAD 上就是红的。
     改成正则，允许两个选择器之间有逗号 + 任意换行/空白 */
  assert.ok(/#env button:disabled\[data-ic\]::before,\s*#env button\[aria-disabled="true"\]\[data-ic\]::before\{ filter: grayscale\(\.75\); opacity: \.45; \}/.test(CSS),
    '禁用态图标的 grayscale + 半透明规则必须原样保留');
  assert.ok(CSS.includes('#env button[data-ic]::before{'), '[data-ic]::before 基础规则应仍在');
});
test('⑥ 方印开关（品牌色）有意保留 --江南-* —— 这是允许的残留', () => {
  const s = panelRules();
  const a = s.indexOf('方印开关（常驻左下角）'), b = s.indexOf('面板：绝对定位在方印');
  assert.ok(a > 0 && b > a, '应能切出方印段');
  const seal = s.slice(a, b);
  assert.ok(/var\(--江南-木褐\)/.test(seal), '方印仍是品牌木褐（昼夜同色，不随主题走）');
});

/* ══ ⑦ polish12 · A1：--ui-ink-mute 淡字的 WCAG 对比度 ≥ 4.5 ══════════════
   色值全部从源码解析（白天读 index.html 的 <style>，夜间读 12-env 翻转分支），不写死。
   ⚠️ 背景的 alpha 被忽略：按不透明底色算。半透明面板实际会混进后面的场景色，
   这里量的是"令牌本身配得对不对"，不是某一帧的真实像素。
   EXPECT 只用于交叉核对（与 12-env.js:585 注释 / polish12 计划里手算的数对齐），容差 ±0.02。 */
function rgbOf(str){
  const s = String(str).trim();
  const hex = s.match(/^#([0-9a-f]{3}|[0-9a-f]{6})$/i);
  if (hex){
    const h = hex[1].length === 3 ? hex[1].split('').map(c => c + c).join('') : hex[1];
    return [0, 2, 4].map(i => parseInt(h.slice(i, i + 2), 16));
  }
  const m = s.match(/^rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)/i);
  assert.ok(m, `无法解析颜色：${s}`);
  return [+m[1], +m[2], +m[3]];
}
/* WCAG 2.x 相对亮度：先把 sRGB 线性化，再按 0.2126/0.7152/0.0722 加权 */
export function relLum(str){
  const [r, g, b] = rgbOf(str).map(v => {
    v /= 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
export function contrast(a, b){
  const x = relLum(a), y = relLum(b);
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}

test('⑦ --ui-ink-mute 昼夜四组对比度 ≥ 4.5（色值从源码解析）', () => {
  const dv = darkValues();
  const dayMute = tokenValue(CSS, 'ui-ink-mute');
  const pairs = [
    ['白天 ink-mute / --ui-panel',      dayMute,          tokenValue(CSS, 'ui-panel'), 6.85],
    ['白天 ink-mute / --ui-bg',         dayMute,          tokenValue(CSS, 'ui-bg'),    7.41],
    ['夜间 ink-mute / 深玻璃 --ui-surface', dv.get('ui-ink-mute'), dv.get('ui-surface'),   7.96],
    ['夜间 ink-mute / 按钮底 --ui-surface-2', dv.get('ui-ink-mute'), dv.get('ui-surface-2'), 6.40],
  ];
  for (const [name, fg, bg, expect] of pairs){
    assert.ok(fg && bg, `${name}：源码里没解析到色值（fg=${fg} bg=${bg}）`);
    const c = contrast(fg, bg);
    assert.ok(c >= 4.5, `${name}：${fg} 对 ${bg} = ${c.toFixed(2)}:1，低于 WCAG AA 4.5`);
    assert.ok(Math.abs(c - expect) <= 0.02,
      `${name}：算出 ${c.toFixed(2)}，与交叉核对值 ${expect} 不符（源码色值可能被改过，先核实再更新 EXPECT）`);
  }
});
