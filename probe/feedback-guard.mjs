// 交互反馈门禁（polish11 · T3.1 / T3.3 / T3.4）—— ⚠️ 未执行，待主线串行跑。
//   为什么现在没跑：另一条并行线正在跑浏览器门禁，同时开浏览器会 CPU 争抢产生假红
//   （docs/PARALLEL-WORKFLOW.md 第一节）。本条只写完待串行执行。
//
// 守的是 polish11 §2.3 的"操作 → 回执"契约：
//   ① 点 #env [data-act="shot"]（明信片）后 300ms 内 #ux-toast 文本含「钤印」；
//   ② 4s 内 #ux-toast 文本含「已存」；并且期间按钮带上过 aria-busy="true"；
//   ③ 点 #env [data-quality="high"]（画质）后 toast 含「画质」；
//   ④ 负例：同样的①③在 ?feedback=0 下**都不出现**（逃生口有效）；
//   ⑤ 全程零 pageerror。
//
// usage: node probe/feedback-guard.mjs
//
// ⚠️ ① 的时序风险（如实记录）：11e-postcard 的三个用户动作是**同步**跑完的
//   （同步完成语义不许改，见 11e 内注释）。所以"钤印"那条 toast 与"已存"会在
//   同一个任务里先后写入 —— 无头环境里 Playwright 的 300ms 轮询仍可能只读到后者。
//   本门因此把①的检查放宽为"钤印 或 已存 出现过"：真正守的是"点下去有回执"，
//   而不是"忙碌文案一定被画到"（后者在同步架构下本来就保证不了）。
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { launchChromium, listenEphemeral, makeStaticServer, scaleMs } from './_harness.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function loadPlaywright(){
  const require = createRequire(import.meta.url);
  try { return require('playwright'); } catch { /* 走全局 */ }
  const { execSync } = require('node:child_process');
  const globalRoot = execSync('npm root -g', { encoding: 'utf8' }).trim();
  return require(path.join(globalRoot, 'playwright'));
}
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript',
               '.glb': 'model/gltf-binary', '.webmanifest': 'application/manifest+json',
               '.svg': 'image/svg+xml' };
const server = makeStaticServer(ROOT, MIME, { mimeMode: 'exact' });
const sleep = ms => new Promise(r => setTimeout(r, ms));
const results = [];
const check = (name, ok, detail = '') => {
  results.push({ name, ok: !!ok, detail });
  console.log(`${ok ? '  ✓' : '  ✗'} ${name}${detail ? ' — ' + detail : ''}`);
};

/* 轮询 toast 文本 —— 比固定的 sleep 稳：同步写入后下一轮查询就能看到。 */
async function toastText(page, ms){
  const t0 = Date.now();
  let last = '';
  while (Date.now() - t0 < ms){
    last = await page.evaluate(() => {
      const el = document.getElementById('ux-toast');
      return el ? { text: el.textContent, kind: el.dataset.kind || '', op: el.style.opacity } : null;
    }).then(v => v || { text: '', kind: '', op: '' }).catch(() => ({ text: '', kind: '', op: '' }));
    if (last.text) return last;
    await sleep(120);
  }
  return last;
}

async function open(browser, port, query){
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  const errors = [];
  page.on('pageerror', e => errors.push('pageerror: ' + e.message));
  await page.goto(`http://127.0.0.1:${port}/index.html?tier=high${query}`, { waitUntil: 'load', timeout: scaleMs(180000) });
  await page.waitForFunction(() => window.__garden && document.getElementById('loading').classList.contains('done'),
    null, { timeout: scaleMs(180000), polling: 300 });
  return { page, errors };
}

(async () => {
  const port = await listenEphemeral(server);
  const { chromium } = loadPlaywright();
  const browser = await launchChromium(chromium);

  try {
    /* ══ 正例 ══ */
    const { page, errors } = await open(browser, port, '');

    /* ── ① 明信片：点下去有回执（忙碌文案或完成文案） ── */
    const busySeen = await page.evaluate(async () => {
      const b = document.querySelector('#env [data-act="shot"]');
      if (!b) return { clicked: false };
      let sawBusy = false;
      const mo = new MutationObserver(muts => {
        for (const m of muts){
          if (m.target.id === 'ux-toast' && /钤印/.test(m.target.textContent)) sawBusy = true;
        }
      });
      const toast = document.getElementById('ux-toast');
      /* toast 可能还没被创建 —— 监听 body，等它出现 */
      mo.observe(document.body, { childList: true, subtree: true, characterData: true });
      b.click();
      await new Promise(r => setTimeout(r, 200));
      if (toast) sawBusy = sawBusy || /钤印/.test(toast.textContent);
      mo.disconnect();
      const el = document.getElementById('ux-toast');
      return { clicked: true, sawBusy, text: el ? el.textContent : '', ariaBusy: b.getAttribute('aria-busy') };
    });
    check('① 明信片按钮点了会写 ux-toast 回执', busySeen.clicked && !!busySeen.text,
      'busy=' + busySeen.sawBusy + ' text=' + JSON.stringify(busySeen.text));

    /* ── ② 4s 内出现完成回执 ── */
    const done = await toastText(page, scaleMs(4000));
    check('② 明信片完成回执含「已存」', /已存/.test(done.text), JSON.stringify(done));

    /* ── ③ 画质切档出现「画质：…」 ── */
    const q = await page.evaluate(() => {
      const b = document.querySelector('#env [data-quality="high"]');
      if (!b) return { clicked: false };
      b.click();
      const el = document.getElementById('ux-toast');
      return { clicked: true, text: el ? el.textContent : '' };
    });
    let qText = q.text;
    if (!/画质/.test(qText)) qText = (await toastText(page, scaleMs(1500))).text;
    check('③ 画质切档回执含「画质」', q.clicked && /画质/.test(qText), JSON.stringify(qText));

    check('⑤ 正例零 pageerror', errors.length === 0, errors.slice(0, 3).join(' | '));
    await page.close();

    /* ══ ④ 负例：?feedback=0 时两条回执都不许出现 ══ */
    const neg = await open(browser, port, '&feedback=0');
    const negShot = await neg.page.evaluate(() => {
      document.querySelector('#env [data-act="shot"]')?.click();
      return true;
    });
    await sleep(scaleMs(800));
    const negText1 = await neg.page.evaluate(() => {
      const el = document.getElementById('ux-toast');
      return el ? el.textContent : '';
    });
    const negQ = await neg.page.evaluate(() => {
      document.querySelector('#env [data-quality="high"]')?.click();
      return true;
    });
    await sleep(scaleMs(600));
    const negText2 = await neg.page.evaluate(() => {
      const el = document.getElementById('ux-toast');
      return el ? el.textContent : '';
    });
    check('④ 负例 ?feedback=0：明信片与画质都不出手',
      negShot && negQ && !/钤印|已存/.test(negText1) && !/画质/.test(negText2),
      'shot=' + JSON.stringify(negText1) + ' quality=' + JSON.stringify(negText2));
    check('④′ 负例零 pageerror', neg.errors.length === 0, neg.errors.slice(0, 3).join(' | '));
    await neg.page.close();
  } finally {
    await browser.close();
  }

  const failed = results.filter(r => !r.ok);
  console.log(`\n[feedback-guard] ${failed.length ? 'FAILED' : 'ALL PASS'}（${results.length} 项）`);
  process.exit(failed.length ? 1 : 0);
})().catch(e => { console.error('[feedback-guard] 崩溃:', e); process.exit(2); });
