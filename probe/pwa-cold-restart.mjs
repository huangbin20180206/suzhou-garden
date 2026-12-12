import { chromium } from 'playwright';
import http from 'node:http';
import fs from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import assert from 'node:assert/strict';
import { launchPersistent } from './_harness.mjs';

/* 第二阶段：真实"冷启动离线"验证。
   与 pwa-cache.mjs 的差别：使用**持久化用户数据目录**，先在线安装 SW 并预热缓存，
   然后**完全关闭浏览器进程**，再以断网状态重新启动——
   验证的是"关掉浏览器后断网重开"的真实用户路径，而不是同一页面会话内的 fetch。 */

const root = fileURLToPath(new URL('../', import.meta.url));
const userDataDir = path.join(root, 'outputs', 'pwa-profile');
const PORT = 8935;

const server = http.createServer(async (req, res) => {
  const pathname = new URL(req.url, 'http://localhost').pathname;
  // 离线阶段用 503 模拟"服务器也不可达"，比直接断更接近真实断网（连接层拒绝）
  if (req.headers['x-probe-down'] === '1') { req.socket.destroy(); return; }
  try {
    const file = path.join(root, pathname === '/' ? 'index.html' : pathname);
    const data = await fs.readFile(file);
    const types = { '.js': 'text/javascript', '.html': 'text/html', '.webmanifest': 'application/manifest+json', '.svg': 'image/svg+xml' };
    res.setHeader('Content-Type', types[path.extname(file)] || 'application/octet-stream');
    res.end(data);
  } catch { res.writeHead(404); res.end(); }
});
await new Promise(resolve => server.listen(PORT, '127.0.0.1', resolve));

let browser;
let phase = 'online-warmup';
/* 每次从**空目录**开始装。不清的话，本机遗留的旧档案会让阶段 2 直接过 —— 那测的是
   上次的缓存而不是这次的安装（见上面阶段 1 那段长注）。 */
await fs.rm(userDataDir, { recursive: true, force: true });
try {
  const errors = [];

  /* ── 阶段 1：在线访问一次，让 SW 安装并预热缓存（使用持久化 profile）──
     ⚠️⚠️ 2026-12-12 复核修：原来这里用 `launchChromium` + `browser.newContext()` ——
     **临时 profile**，SW 注册与 18 个 GLB 缓存全装在临时目录里，浏览器一关就没了。
     而阶段 2 开的是 `launchPersistent(userDataDir)` ⇒ 那个目录是空的：
       实测阶段 2 的 `navigator.serviceWorker.controller` 为 null，`reload` 直接
       `ERR_INTERNET_DISCONNECTED`，随后 120s 等 `.done` 超时。
     ⚠️ 更麻烦的是**它并不是每次红**：本机 `outputs/pwa-profile/` 里有更早某次
       跑出来的陈旧档案时，阶段 2 能接管、能离线、也能过 —— 于是这道门看起来是绿的。
       换句话说它测的是"上次遗留的缓存还能不能用"，不是"这次装得好不好"。
     本门一直不在 verify-all 的链上（链外门），所以这个"看似绿"没人发现。
     ⇒ 现在两阶段共用同一个持久 profile，且**先清空**，保证每次都是冷装。 */
  browser = await launchPersistent(chromium, userDataDir, { viewport: { width: 480, height: 640 } });
  const page = await browser.newPage();
  page.on('pageerror', e => errors.push(`[${phase}] ${e.message}`));
  await page.goto(`http://127.0.0.1:${PORT}/index.html`, { waitUntil: 'load', timeout: 60000 });
  await page.waitForFunction(() => window.__garden && document.getElementById('loading').classList.contains('done'), null, { timeout: 90000 });
  // 等 SW 控制页面（首次加载后注册；controllerchange 表示接管完成）
  const controlled = await page.evaluate(async () => {
    if (!('serviceWorker' in navigator)) return false;
    const reg = await navigator.serviceWorker.ready;
    if (navigator.serviceWorker.controller) return true;
    await new Promise(r => navigator.serviceWorker.addEventListener('controllerchange', r, { once: true }));
    return true;
  }).catch(() => false);
  assert.ok(controlled, 'SW must be registered and controlling the page');
  // 预热 GLB：触发一次真实加载，确保 cache-first 把 4 个模型收进缓存
  await page.waitForFunction(() => {
    const names = new Set();
    window.__garden.scene.traverse(o => { for (const n of ['KoiFish', 'Turtle', 'BananaPlant', 'LotusPlant']) if (o.name.includes(n)) names.add(n); });
    return names.size === 4;
  }, null, { timeout: 60000 });
  /* 2026-10-31：SW 不再在 install 里下载 GLB，而是页面预载结算后回填（sw.js 的 precache-assets）。
     断网之前先等回填完成：轮询缓存，直到 assets/manifest.json 里 precache 的件全部在资产桶里（≤60s）。
     只加等待，判据不变。 */
  const precacheUrls = JSON.parse(await fs.readFile(path.join(root, 'assets/manifest.json'), 'utf8'))
    .assets.filter(a => a.precache).map(a => '/' + a.url);
  const backfilled = await page.evaluate(async (urls) => {
    const t0 = Date.now();
    while (Date.now() - t0 < 60000){
      const keys = (await caches.keys()).filter(k => k.startsWith('suzhou-garden-assets-v'));
      let have = 0;
      for (const u of urls) if (await caches.match(u)) have++;
      if (keys.length && have === urls.length) return { ok: true, have };
      await new Promise(r => setTimeout(r, 500));
    }
    return { ok: false };
  }, precacheUrls);
  if (!backfilled.ok) console.warn('WARN: 60s 内资产回填未完成，继续按原判据断网');
  await browser.close();
  browser = null;
  console.log('PASS: online warmup done (SW installed, 4 GLB cached); browser closed');

  /* ── 阶段 2：完全新的浏览器进程 + 断网 + 冷启动 ──
     Chromium 在离线模式下对顶层导航会先做连接探测，可能直接拒绝（ERR_INTERNET_DISCONNECTED）
     而不给 SW 拦截机会。稳妥做法：先以**在线**打开同一持久化 profile（此时 SW 已是激活态，
     且导航会被 SW 的 network-first 分支接管），再 `context.setOffline(true)` 切断网络，
     然后重新导航——这才是"用着用着断网"以及"离线刷新"的真实路径。 */
  phase = 'offline-cold-restart';
  const ctx2 = await launchPersistent(chromium, userDataDir, { viewport: { width: 480, height: 640 } });
  browser = ctx2;
  const page2 = await ctx2.newPage();
  page2.on('pageerror', e => errors.push(`[${phase}] ${e.message}`));
  ctx2.pages().forEach(p => p.on('pageerror', e => errors.push(`[${phase}] ${e.message}`)));
  await page2.goto(`http://127.0.0.1:${PORT}/index.html`, { waitUntil: 'domcontentloaded', timeout: 60000 });
  await page2.waitForFunction(() => 'serviceWorker' in navigator && !!navigator.serviceWorker.controller, null, { timeout: 60000 });
  console.log('PASS: persistent context reopened, SW controlling before offline switch');
  await ctx2.setOffline(true);
  await page2.reload({ waitUntil: 'domcontentloaded', timeout: 60000 });
  await page2.waitForFunction(() => window.__garden && document.getElementById('loading').classList.contains('done'), null, { timeout: 120000 });
  await page2.waitForFunction(() => {
    const names = new Set();
    window.__garden.scene.traverse(o => { for (const n of ['KoiFish', 'Turtle', 'BananaPlant', 'LotusPlant']) if (o.name.includes(n)) names.add(n); });
    return names.size === 4;
  }, null, { timeout: 90000 });
  assert.deepEqual(errors, [], 'Offline reload after cold restart must have no page errors');
  await page2.screenshot({ path: path.join(root, 'outputs/pwa-offline-cold-restart-v1.png') });
  await fs.writeFile(path.join(root, 'outputs/pwa-cold-restart.json'),
    JSON.stringify({ phase: 'persistent-context-offline-reload', offline: true, boot: true, allFourModels: true, pageErrors: errors }, null, 2));
  console.log('PASS: offline reload after browser-close booted with all four GLB models; screenshot saved');
} finally {
  await browser?.close().catch(() => {});
  await new Promise(resolve => server.close(resolve));
}
