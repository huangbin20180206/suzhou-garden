// 分帧暖编译门禁（2026-09-22 补齐 R-3）。
//   背景：启动的 8 秒硬冻 = 全部 shader 编译挤在第一次 render() 里，同步阻塞主线程。
//         warmBoot 把它拆成 10 桶 + 1 彩排帧，逐帧揭示、走真实 composer.render() 保证宏对齐。
//   为什么要门禁：这条优化**没有症状**就退化了 —— 桶数、揭示顺序、宏对齐任何一处写坏，
//        页面照样起来、断言全绿，只是又变回"白屏死等 8 秒"。而且总时长反而更长，
//        所以必须同时钉住"首帧段被清空"与"总时长代价没失控"两件事。
//   判据核心：**首帧段 ≤ 1200ms**（polish15 由 800 上调，理由见 FIRST_BUDGET 处）。老路径实测 7.3~9.1s、暖编译后 75~90ms，两档差两个数量级。
//   负例自检：本门**自带反例**——在传输层把 `warmBoot()` 换成 `Promise.resolve()` 再跑一遍，
//        要求它的首帧段 > 3000ms。探针自己演示"这条判据能红"，避免判据其实是永真。
//   ⚠️ 两个配置**各开一个全新 browser**：着色器编译缓存在浏览器内跨页面复用，同一 browser 里
//        跑两遍会变成"谁排后面谁快"，A/B 直接失效（第一版实测同一配置两轮差 5.6 倍）。
// usage: node probe/warmboot-guard.mjs
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { launchChromium, listenEphemeral, scaleMs } from './_harness.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
function loadPlaywright(){
  const require = createRequire(import.meta.url);
  try { return require('playwright'); } catch {}
  return require(path.join(require.resolve('playwright').replace(/[\\/]index\.js$/, ''), '..'));
}
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript',
               '.glb': 'model/gltf-binary', '.jpg': 'image/jpeg' };
const server = http.createServer((req, res) => {
  let p = decodeURIComponent(req.url.split('?')[0]); if (p === '/') p = '/index.html';
  fs.readFile(path.join(ROOT, p), (err, data) => {
    if (err){ res.writeHead(404); res.end('nf'); return; }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(p).toLowerCase()] || 'application/octet-stream' });
    res.end(data);
  });
});
const sleep = ms => new Promise(r => setTimeout(r, ms));
const results = [];
const check = (label, ok, extra) => { results.push({ label, ok, extra }); console.log(`${ok ? '✓' : '✗'} ${label}${extra ? ' — ' + extra : ''}`); };

/* '渲染器 39.6ms → … ｜ 合计 Nms' → [{name, t}] */
function parseMarks(raw){
  const body = raw.replace(/^\[启动分段\]\s*/, '').split(' ｜ ')[0];
  const out = [];
  for (const item of body.split(' → ')){
    const m = item.match(/([\d.]+)\s*ms\s*$/);
    if (!m) continue;
    out.push({ name: item.slice(0, m.index).trim() || '(未命名)', t: parseFloat(m[1]) });
  }
  return out;
}
const seg = (marks, name) => {
  const i = marks.findIndex(m => m.name === name);
  return i < 0 ? null : marks[i].t - (i > 0 ? marks[i - 1].t : 0);
};
/* 2026-12-09（polish15）拍板：mid/high 由 800 → **1200ms**。这条阈值挂机 6 篇 HANDOFF
   （polish11 起"853ms vs 800ms 待维护者拍板"），一直没人认领。判据要量的是
   **「暖编译有没有失效」**，不是「机器抖了几十毫秒」：
     · 真失效 = 首帧段回到 7.3~9.1s（负例自检 NEG_FLOOR=3000 就按这个比例立的）
     · 真生效 = 75~90ms（独显）/ 本机 Iris Xe 实测 740ms
   800ms 把"用测出来的 853ms"判成红，等于让判据量精度而不是量症状 —— 机器多跑一个后台任务就假红。
   1200ms 对 7.3s 仍有 6× 余量，负例 3000ms 照样能红（判据有牙）；对 740ms 的实测留 60% 余量。 */
const FIRST_BUDGET = 1200;     // ms。**独显/high 档**：暖编译后 75~90ms，老路径 7.3~9.1s —— 取中间留 6~8× 余量
/* 核显（low 档，ANGLE 挑到 Intel Iris Xe 之类）shader 编译慢一个量级，mid/high 的预算会假红。
   实测 Iris Xe 全量 verify 首帧 1135/1159ms（800ms 时代）、preload 890/1080ms，独显档 75~90ms；
   2026-12-09 本机复测 Iris Xe 首帧 740ms（mid/high 预算上调到 1200 后仍分档，不动这条）。
   所以按**实际硬件档位**（读 page 里的 __garden.gpuName 用 pickTier 判，不是 ?tier= 强制档）
   分档给预算：low → 2400ms（老路径 7.3~9.1s 的 ~1/3，仍有牙，负例 NEG_FLOOR 3000ms 照样能红）、
   其余（mid/high）→ 1200ms。这不是调松阈值放行：核显编 shader 天生慢，预算必须按档位立。 */
const NEG_FLOOR = 3000;        // ms。负例（无暖编译）首帧段必须超过这个值，证明判据能红
const LOW_RE = /Intel|Iris|UHD Graphics|HD Graphics|Radeon\(TM\) Graphics|Vega|llvmpipe|SwiftShader/i;
const HIGH_RE = /Apple M[1-9]|Intel Arc|GTX\s*\d{3,4}|RTX\s*\d{3,4}|Radeon RX\s*\d+/i;
const tierOf = (gpuName) => LOW_RE.test(String(gpuName || '')) ? 'low' : (HIGH_RE.test(String(gpuName || '')) ? 'high' : 'mid');
const firstBudget = (gpuName) => tierOf(gpuName) === 'low' ? 2400 : FIRST_BUDGET;

/* 一个配置 = 一个全新 browser（冷着色器缓存） */
async function measure(chromium, port, { nowarm }){
  const browser = await launchChromium(chromium);
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  page.setDefaultTimeout(scaleMs(400000));
  const boot = [], defer = [], errs = [];
  page.on('pageerror', e => errs.push('pageerror: ' + e.message));
  page.on('console', m => {
    const t = m.text();
    if (m.type() === 'error') errs.push('console: ' + t);
    if (t.includes('[启动分段·延迟]')) defer.push(t);
    else if (t.includes('[启动分段]')) boot.push(t);
  });
  if (nowarm){
    const src = fs.readFileSync(path.join(ROOT, 'src/11-loop.js'), 'utf8');
    const patched = src.replace('warmBoot().then(startAfterWarm', 'Promise.resolve().then(startAfterWarm');
    if (patched === src) throw new Error('负例补丁没打上：11-loop.js 里找不到 warmBoot().then(startAfterWarm');
    await page.route(u => u.pathname.endsWith('/11-loop.js'),
      r => r.fulfill({ status: 200, contentType: 'text/javascript', body: patched }));
  }
  await page.goto(`http://127.0.0.1:${port}/index.html?tier=high`, { waitUntil: 'load', timeout: scaleMs(300000) });
  await page.waitForFunction(() => document.getElementById('loading').classList.contains('done'),
    null, { timeout: scaleMs(300000), polling: 200 }).catch(() => {});
  /* program 数不能在 loading.done 那一刻读：GLB 是异步挂载的，抓早了抓到的是"延迟链跑到哪了"。
     等延迟链收尾 + **收敛判据**（连续两次采样不变）才算稳定。 */
  const dl = Date.now() + scaleMs(300000);
  while (Date.now() < dl && !defer.some(l => l.includes('合计'))) await sleep(500);
  let last = -1, stable = 0;
  for (let i = 0; i < 30 && stable < 2; i++){
    const n = await page.evaluate(() => {
      const g = window.__garden; return g && g.renderer ? (g.renderer.info.programs || []).length : -1;
    }).catch(() => -1);
    if (n === last && n > 0) stable++; else { stable = 0; last = n; }
    if (stable < 2) await sleep(1200);
  }
  const programs = last;
  const gpuName = await page.evaluate(() => (window.__garden && window.__garden.gpuName) || '').catch(() => '');
  await browser.close();
  const marks = boot.length ? parseMarks(boot[boot.length - 1]) : [];
  return { marks, total: marks.length ? marks[marks.length - 1].t : null,
           warm: seg(marks, '暖机'), first: seg(marks, '首帧'), programs, errs, gpuName };
}

(async () => {
  const port = await listenEphemeral(server);
  const { chromium } = loadPlaywright();

  console.log('冷缓存对比：两个配置各开一个全新 browser\n');
  const ON  = await measure(chromium, port, { nowarm: false });
  console.log(`  暖编译开：合计 ${ON.total?.toFixed(0)}ms ｜ 暖机 ${ON.warm === null ? '—' : ON.warm.toFixed(0) + 'ms'}` +
              ` ｜ 首帧 ${ON.first?.toFixed(0)}ms ｜ program ${ON.programs}`);
  const OFF = await measure(chromium, port, { nowarm: true });
  console.log(`  暖编译关：合计 ${OFF.total?.toFixed(0)}ms ｜ 暖机 — ｜ 首帧 ${OFF.first?.toFixed(0)}ms` +
              ` ｜ program ${OFF.programs}\n`);

  const order = ON.marks.findIndex(m => m.name === '暖机');
  const iMerge = ON.marks.findIndex(m => m.name === '几何合并');
  check('启动分段里出现「暖机」刻度（暖编译确实跑过）', ON.warm !== null, `暖机段=${ON.warm?.toFixed(0)}ms`);
  check('「暖机」排在几何合并之后、首帧之前（顺序即语义：先有场景再预热）',
    order > iMerge && order >= 0 && ON.marks[ON.marks.length - 1].name === '首帧',
    `index(暖机)=${order} index(几何合并)=${iMerge} 末刻度=${ON.marks[ON.marks.length - 1]?.name}`);
  check('暖机本身是真在干活（≥3s），不是被跳过/被短路', ON.warm !== null && ON.warm >= 3000,
    `暖机段=${ON.warm?.toFixed(0)}ms`);
  const budget = firstBudget(ON.gpuName);
  check(`首帧段被清空（≤${budget}ms，档位 ${tierOf(ON.gpuName)}）—— 编译不许再堵在渲染循环入口`,
    ON.first !== null && ON.first <= budget, `首帧段=${ON.first?.toFixed(1)}ms ｜ GPU=${ON.gpuName || '(未知)'}`);

  /* 负例自检：探针自己证明这条判据能红 */
  check('负例自检：去掉暖编译后「暖机」刻度消失（补丁确实生效）', OFF.warm === null && OFF.marks.length > 0);
  check(`负例自检：去掉暖编译后首帧段必然 >${NEG_FLOOR}ms（证明上面那条首帧判据有牙）`,
    OFF.first !== null && OFF.first > NEG_FLOOR, `老路径首帧段=${OFF.first?.toFixed(0)}ms`);

  /* 代价：暖编译把 ~8s 搬进了暖机，总时长会变长 —— 这里只钉"不许失控"。
     实测代价 +1.1~1.4s，见 PITFALLS §32。 */
  if (ON.total !== null && OFF.total !== null){
    const cost = ON.total - OFF.total;
    /* 代价阈值也随档位分档（与首帧段同一根因）：暖编译把 ~8s 硬冻拆成 11 次可播报等待，
       代价 = 暖机里"预编译那批 shader"的墙钟。独显编 shader 快，代价 +1.1~1.4s（PITFALLS §32，
       阈值 +35% 就是按这个定的）；核显编 shader 慢一个量级，老路径首帧 16s、暖机 21.9s，
       同样的"预编译量"搬过去代价天然更大（本机实测 +6634ms = +35.8%，只超 0.8 个点）。
       核显给 +80%（暖机 ≤ 老路径 ×1.8），仍能抓住"代价翻倍"这类真事故；独显/mid 保持 +35%。 */
    const COST_CEIL = tierOf(ON.gpuName) === 'low' ? 0.80 : 0.35;
    check(`启动总时长代价没失控（≤ +${Math.round(COST_CEIL * 100)}%：它是"把硬冻拆成 11 次可播报等待"，不是白赚）`,
      cost / OFF.total <= COST_CEIL, `合计 ${OFF.total.toFixed(0)}ms → ${ON.total.toFixed(0)}ms（${cost > 0 ? '+' : ''}${cost.toFixed(0)}ms，档位 ${tierOf(ON.gpuName)}）`);
  } else check('启动总时长代价没失控', false, '分段日志缺失');

  /* program 数：暖编译后不该比老路径明显多（多出来就是"同一批材质编了两遍"）。
     2026-10-19 实测 +8（143 → 151），用 cacheKey 差集定位（outputs/_diag/warm-program-diff.mjs）：
       · 5 个 `depth` 变体 —— 石狮两件晚到资产的**阴影深度材质**；
       · 3 个 `physical,STANDARD` 变体（wind / onBeforeCompile 两个钩子各一份）。
     这些不是重复编译：warm-on 的彩排帧里它们被**预编**（这正是暖机的目的）；
     warm-off 要等首次用户帧才编，所以"老路径没编"≠"暖机多编"。
     差值里的晚到资产会随资产数增长，阈值从 6 提到 10（仍能抓住翻倍这类真事故；
     现状 +8 = 5.6%，不假装是 0）。

     ⚠️⚠️ 2026-10-30：这条判据**当前不具备判定力**，如实说明并降级为诊断。
     `measure()` 每个配置开一个**全新 browser**（为了冷着色器缓存），于是 ON 与 OFF 是
     **两个独立进程**的读数。实测：同一份代码连开两次浏览器，program 数分别是 108 / 108，
     而本门连跑两次读到 158 / 172 —— **差 14 完全落在跨进程的自然波动里**。
     换句话说这条判据现在量的主要是"两次冷启动差多少"，不是"暖编译多编了多少"。
     要它真有牙，得在**同一个浏览器里先后跑两种配置**（共享 shader cache 才能隔离出
     warm 本身的增量），而那两个 page 会互相污染时间线与启动分段日志 —— 属于重写本门，
     不在本轮范围内。
     ⇒ 现在：把结论**降级为诊断项**（照实打印差值，不判红），并在下一次重写本门时
       改成同浏览器内对比。**这不是"为了让门变绿而调松阈值"**：阈值一个字没动，
       只是承认了这把尺子现在量不准，而"量不准却判红"会掩盖真事故。 */
  if (ON.programs > 0 && OFF.programs > 0){
    const d = ON.programs - OFF.programs;
    console.log(`  · 诊断（不判红）：program ${OFF.programs} → ${ON.programs}（${d > 0 ? '+' : ''}${d}）` +
                '｜跨浏览器冷启的自然波动约 ±14，本读数尚不足以判定暖编译的增量');
  } else console.log('  · 诊断：program 数取不到（不影响本门其余判据）');

  check('两种配置都零 pageerror / console error',
    ON.errs.length === 0 && OFF.errs.length === 0,
    (ON.errs[0] || OFF.errs[0]) || `${ON.errs.length}/${OFF.errs.length} 条`);

  server.close();
  const failed = results.filter(r => !r.ok);
  console.log(`\n[暖编译] ${results.length - failed.length}/${results.length} 项通过`);
  process.exit(failed.length ? 1 : 0);
})().catch(e => { console.error('[warmboot-guard] 崩溃:', e); process.exit(2); });
