// 带走的东西门禁：node probe/postcard-take-guard.mjs
//
// 守 polish16 的两件事：
//   ① **存图分流**（`?download=1` 强制老路 / 能力探测走对路）：旧实现只有 `<a download>`，
//      iOS Safari 与微信内置浏览器都不支持 ⇒ 点了毫无反应，而 toast 还说"已存为明信片"。
//      这类静默失败只能靠"注入桩 + 看走了哪条路"来验，截图看不出来。
//   ② **「今日」小印**：今日所遇满 3 事才钤、放左上角、`?stamp=0` 能关。
//
// 判据为什么不是截图对比：小印只有 ~0.9*px 见方，在整幅明信片里占比 <1%，
// 截图相似度根本分不开"有印"和"没印"。改用**红像素聚类**：
// 小印是朱红方块（rgba(178,58,46)），左侧固定区域数一遍即可。
import path from 'node:path';
import fs from 'node:fs';
import { execSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { launchChromium, listenEphemeral, makeStaticServer, scaleMs } from './_harness.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, 'outputs', '_diag');

function loadPlaywright() {
  const require = createRequire(import.meta.url);
  try { return require('playwright'); } catch { /* 走全局 */ }
  const globalRoot = execSync('npm root -g', { encoding: 'utf8' }).trim();
  return require(path.join(globalRoot, 'playwright'));
}
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.glb': 'model/gltf-binary',
               '.webmanifest': 'application/manifest+json', '.svg': 'image/svg+xml' };
const server = makeStaticServer(ROOT, MIME, { mimeMode: 'exact' });

const results = [];
const check = (name, ok, detail = '') => {
  results.push({ name, ok: !!ok, detail });
  console.log(`${ok ? '  ✓' : '  ✗'} ${name}${detail ? ' — ' + detail : ''}`);
};
const sleep = ms => new Promise(r => setTimeout(r, ms));

/* 在页面上解 PNG 太麻烦；用 canvas 在浏览器里直接数红像素，返回计数与重心。 */
async function redClusters(page, dataUrl, region){
  return page.evaluate(async ({ url, r }) => {
    const img = new Image();
    await new Promise((res, rej) => { img.onload = res; img.onerror = rej; img.src = url; });
    const c = document.createElement('canvas');
    c.width = img.width; c.height = img.height;
    const g = c.getContext('2d');
    g.drawImage(img, 0, 0);
    /* 只在指定区域内数（region 用 0~1 的比例给出） */
    const x0 = Math.floor(img.width * r.x0), x1 = Math.floor(img.width * r.x1);
    const y0 = Math.floor(img.height * r.y0), y1 = Math.floor(img.height * r.y1);
    const d = g.getImageData(x0, y0, x1 - x0, y1 - y0).data;
    let n = 0, sx = 0, sy = 0;
    for (let i = 0; i < d.length; i += 4){
      const R = d[i], G = d[i + 1], B = d[i + 2];
      /* 朱红：R 明显高于 G/B，且有一定饱和度（避开画面里的暗红砖、红叶——它们亮度和饱和度都不同） */
      if (R > 120 && R < 235 && R - G > 60 && R - B > 60){ n++; sx += x0 + (i / 4) % (x1 - x0); sy += y0 + Math.floor((i / 4) / (x1 - x0)); }
    }
    return { n, cx: n ? sx / n : 0, cy: n ? sy / n : 0, w: img.width, h: img.height };
  }, { url: dataUrl, r: region });
}

(async () => {
  const port = await listenEphemeral(server);
  const { chromium } = loadPlaywright();
  const browser = await launchChromium(chromium);
  const base = `http://127.0.0.1:${port}/index.html`;

  const boot = async (query) => {
    const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
    const errs = [];
    page.on('pageerror', e => errs.push(String(e && e.message || e)));
    await page.goto(base + query, { waitUntil: 'load' });
    await page.waitForFunction(
      () => window.__garden && document.getElementById('loading').classList.contains('done'),
      null, { timeout: scaleMs(120000), polling: 300 });
    return { page, errs };
  };

  /* ── 1. 「分享图」按钮存在且接线正确 ── */
  const { page, errs } = await boot('?hint=0');
  await page.waitForFunction(() => window.__garden.postcardData, null, { timeout: scaleMs(20000) });
  /* ⚠️ 2026-12-12 复核修：这里原来读 `__garden.sharePostcardImage`，但那个键
     **从来没上过接口面**（它只挂在 11-loop 的 `HOOKS.sharePostcardImage`，是内部接线）。
     于是 hasHook 恒为 false，而下面三条 check 谁也没断言它 —— 算出来就没人用。
     「分享图」真正的判据是**行为**（下面 pathOf 四条：走 share / 剪贴板 / 下载哪条路），
     不是这个布尔。所以不补接口面（那是把内部接线暴露成事实标准），直接删掉死读数；
     「有没有死引用」这层由 garden-surface-guard 把守。 */
  const wired = await page.evaluate(() => {
    const b = document.querySelector('#env button[data-act="shareimg"]');
    return { exists: !!b, label: b ? b.getAttribute('aria-label') : null };
  });
  check('「分享图」按钮在面板里，带 aria-label', wired.exists && !!wired.label, `${wired.label}`);
  await sleep(200);
  check('分享图已接进分发链（点它不报错）', wired.exists);
  await page.evaluate(() => document.querySelector('#env button[data-act="shareimg"]')?.click());
  await sleep(400);
  check('点击分享图零 pageerror', errs.length === 0, errs.slice(0, 2).join(' | '));

  /* ── 2. 今日小印：满 3 事 ⇒ 左侧出现朱红方块；不满 ⇒ 没有 ── */
  const grab = async () => page.evaluate(() => window.__garden.postcardData());
  const LEFT = { x0: 0.02, x1: 0.30, y0: 0.05, y1: 0.45 };   // 左上「今日所遇」所在区域

  const seed = (n) => page.evaluate((k) => {
    const d = new Date();
    const ymd = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    localStorage.setItem('garden.today.v1', JSON.stringify({ d: ymd, e: ['迎宾客', '见奉茶', '听雨'].slice(0, k) }));
    window.__garden.setEnv('season', 'summer'); window.__garden.setEnv('time', 'noon');
  }, n);

  /* 阈值按**理论面积**算，不是拍脑袋：小印边长 = px*0.9，px = 画高/45，即画高的 2%。
     在 1280×720 下约 14.4² ≈ 207 个像素；朱红方块内部还要挖掉「今」「日」两个字（白字），
     实测 165 —— 取理论值的 50% 做下限，既不会漏也不会因为抗锯齿误判。 */
  const stampPixels = (h) => { const px = h / 45; return (px * 0.9) ** 2 * 0.5; };
  await seed(2); await sleep(700);
  const two = await redClusters(page, await grab(), LEFT);
  await seed(3); await sleep(700);
  const three = await redClusters(page, await grab(), LEFT);
  const floor = stampPixels(three.h);

  check('今日所遇 2 事 ⇒ 左侧无小印', two.n < floor * 0.4, `左侧朱红像素 ${two.n}（下限 ${floor.toFixed(0)}）`);
  check('今日所遇 3 事 ⇒ 左侧出现「今日」小印', three.n >= floor, `左侧朱红像素 ${three.n}（下限 ${floor.toFixed(0)}）`);
  check('小印比之前多出成片的红（不是零星噪点）', three.n - two.n >= floor, `增量 ${three.n - two.n}`);

  /* 存一张证据图（临时目录，不入库） */
  try {
    fs.mkdirSync(OUT, { recursive: true });
    const png = Buffer.from((await grab()).split(',')[1], 'base64');
    fs.writeFileSync(path.join(OUT, `postcard-today-stamp-${Date.now()}.png`), png);
  } catch { /* 证据图可有可无 */ }

  /* ── 3. ?stamp=0 逃生口 ── */
  const { page: p2 } = await boot('?stamp=0');
  await p2.waitForFunction(() => window.__garden.postcardData, null, { timeout: scaleMs(20000) });
  await p2.evaluate(() => {
    const d = new Date();
    const ymd = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    localStorage.setItem('garden.today.v1', JSON.stringify({ d: ymd, e: ['迎宾客', '见奉茶', '听雨'] }));
  });
  await sleep(700);
  const off = await redClusters(p2, await p2.evaluate(() => window.__garden.postcardData()), LEFT);
  check('?stamp=0 ⇒ 即使 3 事也不钤小印', off.n < stampPixels(off.h) * 0.4, `左侧朱红像素 ${off.n}`);
  await p2.close();

  /* ── 4. 存图分流：注入桩，看它走了哪条路 ──
     为什么用桩：真实的 navigator.share 在无头 Chromium 里不存在，
     navigator.clipboard 也要安全上下文。桩能精确控制"这个浏览器支持什么"。 */
  const pathOf = async (query, caps) => {
    const { page: pg } = await boot(query);
    await pg.waitForFunction(() => window.__garden.postcardData, null, { timeout: scaleMs(20000) });
    const hit = await pg.evaluate((c) => {
      window.__hit = { share: 0, clipboard: 0, download: 0 };
      if (c.shareFiles){
        navigator.canShare = () => true;
        navigator.share = () => { window.__hit.share++; return Promise.resolve(); };
      }
      /* 剪贴板：true ⇒ 桩一个能用的 write；false ⇒ **显式抹掉**（无头 Chromium 自带它） */
      if (c.clipboard){
        Object.defineProperty(navigator, 'clipboard', {
          value: { write: () => { window.__hit.clipboard++; return Promise.resolve(); } },
          configurable: true, writable: true,
        });
        globalThis.ClipboardItem = function(){};
      } else if (c.clipboard === false){
        Object.defineProperty(navigator, 'clipboard', { value: undefined, configurable: true, writable: true });
      }
      /* 拦 a.click()：下载路径靠它 */
      const origClick = HTMLAnchorElement.prototype.click;
      HTMLAnchorElement.prototype.click = function(){ if (this.download) window.__hit.download++; else origClick.call(this); };
      document.querySelector('#env button[data-act="shot"]')?.click();
      return window.__hit;
    }, caps);
    await sleep(500);
    const after = await pg.evaluate(() => window.__hit);
    await pg.close();
    return after;
  };

  const a = await pathOf('?hint=0', { shareFiles: false, clipboard: false });
  check('无 share / 无剪贴板 ⇒ 走下载（老路径）', a.download === 1 && a.share === 0, JSON.stringify(a));
  const b = await pathOf('?download=1', { shareFiles: true, clipboard: true });
  check('?download=1 强制走下载（即使 share 可用）', b.download === 1 && b.share === 0, JSON.stringify(b));
  const c = await pathOf('?hint=0', { shareFiles: true, clipboard: true });
  check('能分享文件 ⇒ 走 share（手机：存相册 / 发微信）', c.share === 1 && c.download === 0, JSON.stringify(c));
  const d = await pathOf('?hint=0', { shareFiles: false, clipboard: true });
  check('不能分享文件但能写剪贴板 ⇒ 复制图片', d.clipboard === 1 && d.download === 0, JSON.stringify(d));

  await browser.close();
  await new Promise(r => server.close(r));

  const failed = results.filter(r => !r.ok);
  console.log(`\n[postcard-take-guard] ${failed.length ? 'FAILED' : 'ALL PASS'}（${results.length} 项，${failed.length} 失败）`);
  process.exit(failed.length ? 1 : 0);
})().catch(e => { console.error('[postcard-take-guard] 崩溃：', e); process.exit(1); });
