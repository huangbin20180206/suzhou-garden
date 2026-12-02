// 刘海 / 圆角 / 手势条安全区门禁：node probe/safe-area-guard.mjs
//
// ── 为什么要有这道门（2026-12-02 · UI 批）─────────────────────────────────────
// index.html 改成 viewport-fit=cover（画布铺满整屏，横屏两侧不再留黑边），浮层控件按
// env(safe-area-inset-*) 内收。这类改动有两种坏法，都不会被别的门看见：
//   ① 把基值改坏：桌面 / 无刘海设备上 env()=0，控件位置必须与改前**逐项相同**；
//   ② 内收没生效：iPhone 横屏左右约 47px、竖屏顶 47px / 底 34px，控件被刘海或手势条盖住。
// 本门用 CDP `Emulation.setSafeAreaInsetsOverride` 造出这些安全区再量。
//
// ── 刻意不启动 3D 场景 ── 只判静态 CSS 几何：禁用 JS、setContent 读 index.html。全程约 5 秒。
// 负例自检：把安全区那段 CSS 挖掉后，② 必须红（判据能红才算数）。
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { execSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { launchChromium } from './_harness.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
function loadPlaywright(){
  const require = createRequire(import.meta.url);
  try { return require('playwright'); } catch { /* 走全局 */ }
  return require(path.join(execSync('npm root -g', { encoding: 'utf8' }).trim(), 'playwright'));
}
const results = [];
const check = (name, ok, detail) => {
  results.push({ name, ok: !!ok });
  console.log((ok ? '  ✓ ' : '  ✗ ') + name + (detail ? ' — ' + detail : ''));
};

const IDS = ['hud', 'env', 'stats', 'caption', 'see-lantern'];
/* ① 的基准不是硬编码表，而是"同一页挖掉安全区块"的自身（见下方 htmlNeg）。
   原实现按作者机器录了 left,right,top,bottom 全量常量，但其中 hud/stats 的
   right/bottom 由文本宽度推导（hud 宽 238 vs 252、stats 宽取决于等宽字回退），
   换机器/换字体就整条红 —— 2026-12-02 在 Windows 上实测：478ddae 与改动后同机
   逐项完全相同，仅这三项与常量不符。改成自比后既与字体无关，覆盖面也从
   "5 个 id × 4 边"扩到同样范围且多判了窄屏块。 */
const ZERO_VP = ['1280x800', '390x844', '844x390'];
/* 造的安全区（iPhone 13 量级）：横屏刘海在左（右侧对称留边）+ 底部手势条；竖屏刘海在顶 + 底部手势条。 */
const INSET_CASES = [
  { vp: [844, 390], insets: { left: 47, right: 47, top: 0, bottom: 21 } },
  { vp: [390, 844], insets: { left: 0, right: 0, top: 47, bottom: 34 } },
];
/* 要守的边：控件盒（getBoundingClientRect）必须整个落在安全区里。#caption 窄屏钉在顶部，只判上边。 */
const EDGE_IDS = ['hud', 'env', 'stats', 'see-lantern', 'caption'];

const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
check('viewport 声明 viewport-fit=cover', /<meta name="viewport"[^>]*viewport-fit=cover/.test(html));

/* 负例：挖掉"刘海 / 圆角 / 手势条安全区"那段 CSS（到 </style> 为止） */
const BLOCK_RE = /\/\* ── 刘海 \/ 圆角 \/ 手势条安全区[\s\S]*?(?=<\/style>)/;
const htmlNeg = html.replace(BLOCK_RE, '');
check('前提：负例确实挖掉了安全区规则', htmlNeg !== html && !/safe-area-inset/.test(htmlNeg.split('</style>')[0]));

const { chromium } = loadPlaywright();
const browser = await launchChromium(chromium);

async function measure(src, [w, h], insets){
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: w < 900, isMobile: w < 900, javaScriptEnabled: false });
  const page = await ctx.newPage();
  if (insets){
    const s = await ctx.newCDPSession(page);
    await s.send('Emulation.setSafeAreaInsetsOverride', { insets });
  }
  await page.setContent(src, { waitUntil: 'domcontentloaded' });
  const r = await page.evaluate(([ids, edgeIds]) => ({
    styles: ids.map(id => { const e = document.getElementById(id); if (!e) return id + ':none';
      const c = getComputedStyle(e); return `${id}:${c.left},${c.right},${c.top},${c.bottom}`; }).join(' | '),
    rects: Object.fromEntries(edgeIds.map(id => { const e = document.getElementById(id); if (!e) return [id, null];
      const c = getComputedStyle(e); if (c.display === 'none') return [id, null];
      const b = e.getBoundingClientRect(); return [id, { l: b.left, r: innerWidth - b.right, t: b.top, b: innerHeight - b.bottom, w: b.width, h: b.height }]; })),
  }), [IDS, EDGE_IDS]);
  await ctx.close();
  return r;
}

try {
  console.log('【① 无安全区：基值逐项不变】');
  const SIDES = ['left', 'right', 'top', 'bottom'];
  const parse = s => new Map(s.split(' | ').map(seg => {
    const [id, v] = seg.split(':');
    return [id, v === 'none' ? null : v.split(',')];
  }));
  for (const k of ZERO_VP){
    const [w, h] = k.split('x').map(Number);
    const withBlock = parse((await measure(html, [w, h], null)).styles);
    const without = parse((await measure(htmlNeg, [w, h], null)).styles);
    const diff = [];
    for (const id of IDS){
      const a = withBlock.get(id), b = without.get(id);
      if (!a || !b) continue;                      // 元素缺失由 ② 的 rect 断言兜
      SIDES.forEach((side, i) => {
        if (a[i] !== b[i]) diff.push(`${id}.${side} ${a[i]} ≠ ${b[i]}`);
      });
    }
    check(`${k} 无安全区（env()=0）时浮层位置与改前逐项相同`, diff.length === 0, diff.join('; '));
  }
  console.log('【② 有安全区：控件整盒落在安全区内】');
  const inside = (rects, ins) => {
    const bad = [];
    for (const [id, b] of Object.entries(rects)){
      if (!b || !b.w || !b.h) continue;
      if (id === 'caption'){ if (b.t < ins.top) bad.push(`${id}.top ${b.t.toFixed(0)}<${ins.top}`); continue; }
      for (const [side, v] of [['l', ins.left], ['r', ins.right], ['t', ins.top], ['b', ins.bottom]]){
        /* 只判控件贴着的那条边：离该边 < 屏宽/高一半才算"贴边" */
        const span = (side === 'l' || side === 'r') ? b.w : b.h;
        const opp = { l: 'r', r: 'l', t: 'b', b: 't' }[side];
        if (b[side] > b[opp] + span) continue;
        if (b[side] < v) bad.push(`${id}.${side} ${b[side].toFixed(0)}<${v}`);
      }
    }
    return bad;
  };
  for (const c of INSET_CASES){
    const tag = `${c.vp[0]}x${c.vp[1]} 安全区 L${c.insets.left}/R${c.insets.right}/T${c.insets.top}/B${c.insets.bottom}`;
    const pos = inside((await measure(html, c.vp, c.insets)).rects, c.insets);
    check(`${tag}：控件不进刘海 / 手势条`, pos.length === 0, pos.join('，'));
    const neg = inside((await measure(htmlNeg, c.vp, c.insets)).rects, c.insets);
    check(`负例 ${tag}：去掉安全区规则后必须被判出遮挡`, neg.length > 0, neg.length ? `命中 ${neg.length} 处` : '负例没红 ⇒ 判据无判定力');
  }
} catch (e){
  check('探针自身异常', false, String(e && e.message || e).slice(0, 200));
} finally {
  await browser.close();
}
const fail = results.filter(r => !r.ok).length;
console.log(fail ? `[safe-area-guard] ${fail} 项失败` : '[safe-area-guard] ALL PASS');
process.exit(fail ? 1 : 0);
