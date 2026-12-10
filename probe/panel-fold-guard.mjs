// 窄屏分组折叠守卫：node probe/panel-fold-guard.mjs
//
// 守 polish17 · P0：375×812 下打开面板，52 个按钮 8 行全平铺，占 94% 宽 / 78% 屏面积。
// 第一次来的人想换个天气要在 52 个按钮里找 —— 引导把他教会了，面对的还是一堵按钮墙。
//
// 改动：窄屏/触屏档按 data-group 折叠，默认只展开第一组（环境 = 时段/季节/天气），
// 顶部四个标签从"滚动跳转"变成"切换展开哪一组"。
//
// 本门守四件事（每一条都对应一个会悄悄坏掉的假设）：
//   ① 窄屏默认只展开一组，面板显著变矮（从 78% 屏面积降到 ~30%）
//   ② 点标签能切换 —— 而且切过去的那一组真的有按钮可见（不是切了个空壳）
//   ③ 桌面档**一个字不动**：8 行全展开、行高仍是 panel-groups-guard 的基线
//      （panel-groups-guard 自己也在守，但那条门一旦被跳过，这里要有第二道）
//   ④ 逃生口 ?fold=0 把行为退回"全展开"
//
// 判据全部读 DOM 的 computedStyle / 行数，不拍像素截图 —— 折叠是布局事实，不是观感。
import path from 'node:path';
import { execSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { launchChromium, listenEphemeral, makeStaticServer, scaleMs } from './_harness.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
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

const openPanel = async (page) => {
  await page.evaluate(() => {
    const env = document.getElementById('env');
    if (!env.classList.contains('expanded')) env.querySelector('.drawer-toggle').click();
  });
  await page.waitForFunction(() => {
    const s = getComputedStyle(document.querySelector('#env .drawer-content'));
    return s.visibility === 'visible' && Number(s.opacity) > 0.9;
  }, null, { timeout: 5000, polling: 50 }).catch(() => {});
  await sleep(320);
};
const readRows = (page) => page.evaluate(() => {
  const rows = [...document.querySelectorAll('#env .row[data-group]')];
  return rows.map(r => ({
    g: r.dataset.group,
    shown: getComputedStyle(r).display !== 'none',
    h: Math.round(r.getBoundingClientRect().height),
    btns: r.querySelectorAll('button').length,
  }));
});
const panelBox = (page) => page.evaluate(() => {
  const d = document.getElementById('drawer-content').getBoundingClientRect();
  return { w: Math.round(d.width), h: Math.round(d.height),
           pct: +(d.width * d.height / (innerWidth * innerHeight) * 100).toFixed(0) };
});

(async () => {
  const port = await listenEphemeral(server);
  const { chromium } = loadPlaywright();
  const browser = await launchChromium(chromium);
  const base = `http://127.0.0.1:${port}/index.html`;
  const boot = async (q, vp) => {
    const ctx = await browser.newContext({ viewport: vp, deviceScaleFactor: 1, hasTouch: vp.width < 800, isMobile: vp.width < 800 });
    const page = await ctx.newPage();
    const errs = [];
    page.on('pageerror', e => errs.push(String(e && e.message || e)));
    await page.goto(base + q, { waitUntil: 'load' });
    await page.waitForFunction(
      () => window.__garden && document.getElementById('loading').classList.contains('done'),
      null, { timeout: scaleMs(180000), polling: 400 });
    await sleep(700);
    return { page, ctx, errs };
  };

  /* ══ ① 窄屏：默认折叠，面板显著变矮 ══ */
  {
    console.log('\n── 375×812 触屏档 ──');
    const { page, ctx, errs } = await boot('', { width: 375, height: 812 });
    await openPanel(page);
    const narrow = await page.evaluate(() => document.body.classList.contains('narrow-fold'));
    check('窄屏挂了 narrow-fold（折叠生效的前提）', narrow === true, String(narrow));

    const rows = await readRows(page);
    const shown = rows.filter(r => r.shown);
    check('默认只展开一组（不是 8 行全平铺）', shown.length < rows.length,
      `可见 ${shown.length} / ${rows.length} 行`);
    check('默认展开的是「环境」组（时段/季节/天气）',
      shown.length > 0 && shown.every(r => r.g === 'env'),
      `可见组：${[...new Set(shown.map(r => r.g))].join(',')}`);
    check('可见行确实有按钮（不是切了个空壳）',
      shown.every(r => r.btns > 0), shown.map(r => `${r.g}:${r.btns}`).join(' '));

    const box = await panelBox(page);
    check('面板显著变矮（屏面积 ≤45%，改动前实测 78%）', box.pct <= 45, `${box.pct}%（${box.w}×${box.h}）`);

    /* ══ ② 点标签能切换 ══ */
    const switched = await page.evaluate(async () => {
      const pick = (g) => [...document.querySelectorAll('#env-groups span')].find(s => s.dataset.g === g);
      const read = () => [...document.querySelectorAll('#env .row[data-group]')]
        .filter(r => getComputedStyle(r).display !== 'none').map(r => r.dataset.group);
      const out = { initial: read() };
      for (const g of ['view', 'out', 'scene']){
        const sp = pick(g);
        if (!sp) { out[g] = null; continue; }
        sp.click();
        await new Promise(r => setTimeout(r, 260));
        out[g] = read();
        out[g + '_navOn'] = [...document.querySelectorAll('#env-groups span.on')].map(s => s.dataset.g);
      }
      return out;
    });
    for (const g of ['view', 'out', 'scene']){
      check(`点「${g}」标签 ⇒ 只显示该组`,
        Array.isArray(switched[g]) && switched[g].length > 0 && switched[g].every(x => x === g),
        JSON.stringify(switched[g]));
      check(`点「${g}」后导航高亮跟着走`,
        Array.isArray(switched[g + '_navOn']) && switched[g + '_navOn'].join(',') === g,
        JSON.stringify(switched[g + '_navOn']));
    }
    check('折叠全程零 pageerror', errs.length === 0, errs.slice(0, 2).join(' | '));
    await ctx.close();
  }

  /* ══ ③ 桌面档：一个字不动 ══ */
  {
    console.log('\n── 1440×900 桌面档（必须与改动前逐项相等）──');
    const { page, ctx } = await boot('', { width: 1440, height: 900 });
    await openPanel(page);
    const narrow = await page.evaluate(() => document.body.classList.contains('narrow-fold'));
    check('桌面**不挂** narrow-fold', narrow === false, String(narrow));

    const rows = await readRows(page);
    check('桌面 8 行全部可见（折叠一位不影响桌面）', rows.every(r => r.shown),
      `可见 ${rows.filter(r => r.shown).length} / ${rows.length}`);
    /* 与 panel-groups-guard 的基线同值；本门只是第二道保险 */
    const BASE = [46, 28, 27, 27, 27, 28, 27, 27];
    check('桌面 8 行行高 = 改动前基线（±1px 容抗锯齿）',
      rows.every((r, i) => Math.abs(r.h - BASE[i]) <= 1),
      `实测 ${rows.map(r => r.h).join('/')}`);

    /* ══ ④ 逃生口 ══ */
    await ctx.close();
    const off = await boot('?fold=0', { width: 375, height: 812 });
    await openPanel(off.page);
    const offNarrow = await off.page.evaluate(() => document.body.classList.contains('narrow-fold'));
    check('?fold=0 逃生口：窄屏也不折叠', offNarrow === false, String(offNarrow));
    const offRows = await readRows(off.page);
    check('?fold=0 时窄屏 8 行全展开（回到旧行为）', offRows.every(r => r.shown),
      `可见 ${offRows.filter(r => r.shown).length} / ${offRows.length}`);
    await off.ctx.close();
  }

  await browser.close();
  await new Promise(r => server.close(r));

  const failed = results.filter(r => !r.ok);
  console.log(`\n[panel-fold-guard] ${failed.length ? 'FAILED' : 'ALL PASS'}（${results.length} 项，${failed.length} 失败）`);
  process.exit(failed.length ? 1 : 0);
})().catch(e => { console.error('[panel-fold-guard] 崩溃：', e); process.exit(1); });
