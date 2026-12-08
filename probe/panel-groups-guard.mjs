// 面板分组与组导航门禁（polish11 · T2）：node probe/panel-groups-guard.mjs
//
// 守的是 research/polish11-plan.md §2.2 的六条验收，外加两条"白天逐字节不变"的回归：
//   ① 8 个 .row 都带 data-group，取值 ∈ {env,scene,q,view,flower,out}；
//   ② #env-groups 有 4 枚 span、可直接点（不是 button：smoke 断言 #env button 全员 aria-pressed）；
//   ③ 320×640 无横向溢出；
//   ④ 390×844 展开后「一屏放得下」（scrollH-clientH ≤ 2）—— 导航**不进内容流**，所以这条
//      必须与改动前一致；同时断言导航没把 scrollH 撑大（正面对照：有/无导航的 scrollH 相等）；
//   ⑤ 点"留影"后该行 top 落在面板可视区内；
//   ⑥ 负例：临时删掉某行的 data-group，判据①必须为假（在探针里做，不改文件）；
//   ⑦ 组导航不许挡住 mobile-panel-guard 的"点面板外收起"点击点
//      （elementFromPoint(视口中心, 面板顶边-20) 不在 #env-groups 内）；
//   ⑧ 白天不解题：面板外框描边仍是 rgba(96,72,48,.55)，8 行行高仍是 46/28/27/27/27/28/27/27。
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

const GROUPS = new Set(['env', 'secene', 'scene', 'q', 'view', 'flower', 'out']);
const VALID = ['env', 'scene', 'q', 'view', 'flower', 'out'];
/* 白天基线：改动前（a114b25）实测的 8 行行高与面板外框描边 */
const DAY_ROW_H = [46, 28, 27, 27, 27, 28, 27, 27];
const DAY_BORDER = 'rgba(96, 72, 48, 0.55)';

(async () => {
  const t0 = Date.now();
  const port = await listenEphemeral(server);
  const { chromium } = loadPlaywright();
  const browser = await launchChromium(chromium);
  const base = `http://127.0.0.1:${port}/index.html`;
  console.log(`\n[panel-groups-guard] ${base}`);

  const openPanel = async (page) => {
    await page.evaluate(() => {
      const env = document.getElementById('env');
      if (!env.classList.contains('expanded')) env.querySelector('.drawer-toggle').click();
    });
    await page.waitForFunction(() => {
      const s = getComputedStyle(document.querySelector('#env .drawer-content'));
      return s.visibility === 'visible' && Number(s.opacity) > 0.9 && s.pointerEvents !== 'none';
    }, null, { timeout: 5000, polling: 50 }).catch(() => {});
    await sleep(260);           // 等入场 220ms 过渡落定（导航定位也在展开后写）
  };

  /* ══ 桌面 1440×900：分组属性 + 导航 + 白天基线 ══ */
  {
    console.log('\n── 桌面 1440×900 ──');
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
    const page = await ctx.newPage();
    const errs = [];
    page.on('pageerror', e => errs.push(String(e && e.message || e)));
    await page.goto(base, { waitUntil: 'commit', timeout: scaleMs(240000) });
    await page.waitForFunction(() => !!window.__garden, null, { timeout: scaleMs(600000), polling: 500 });
    await page.waitForFunction(() => window.__garden && document.getElementById('loading').classList.contains('done'),
      null, { timeout: scaleMs(600000), polling: 500 });
    await sleep(900);

    /* ① 8 行都带 data-group（改动前先量，确保不是"展开才注入"） */
    const g = await page.evaluate(() => {
      const rows = [...document.querySelectorAll('#env .row')];
      return { n: rows.length, vals: rows.map(r => r.dataset.group || null) };
    });
    check('① 8 个 .row 全部带 data-group 且取值合法',
      g.n === 8 && g.vals.every(v => v && ['env','scene','q','view','flower','out'].includes(v)),
      `${g.n} 行：${g.vals.join(',')}`);
    check('①b 分组覆盖 6 组（env×3 / scene / q / view / flower / out）',
      [...new Set(g.vals)].length === 6 && g.vals.filter(v => v === 'env').length === 3,
      `去重后 ${[...new Set(g.vals)].join(',')}`);

    await openPanel(page);

    /* ② 组导航：4 枚 span，且可点（不挡 #env 的 button 口径） */
    const nav = await page.evaluate(() => {
      const n = document.getElementById('env-groups');
      if (!n) return null;
      const spans = [...n.querySelectorAll('span[role="button"]')];
      const env = document.getElementById('env');
      return {
        insideEnv: env.contains(n),
        inContent: document.querySelector('#env .drawer-content').contains(n),
        n: spans.length,
        labels: spans.map(s => s.textContent.trim()),
        tabbable: spans.every(s => s.getAttribute('tabindex') === '0'),
        buttons: n.querySelectorAll('button').length,
        pe: getComputedStyle(n).pointerEvents,
        display: getComputedStyle(n).display,
      };
    });
    check('② #env-groups 存在且挂在 #env 内（不在 .drawer-content 里）',
      !!nav && nav.insideEnv && !nav.inContent, nav ? `insideEnv=${nav.insideEnv} inContent=${nav.inContent}` : '缺失');
    check('②b 组导航是 4 枚 span[role=button]，没有 button（不破 smoke 的 aria-pressed 口径）',
      !!nav && nav.n === 4 && nav.buttons === 0 && nav.tabbable,
      nav ? `${nav.labels.join(' / ')}（button=${nav.buttons}）` : '缺失');
    check('②c 展开态导航可见且可点',
      !!nav && nav.display === 'flex' && nav.pe !== 'none', nav ? `${nav.display}/${nav.pe}` : '缺失');

    /* ⑦ 导航不许挡住"点面板外收起"的点击点 */
    const cover = await page.evaluate(() => {
      const pr = document.querySelector('#env .drawer-content').getBoundingClientRect();
      const el = document.elementFromPoint(Math.round(innerWidth / 2), Math.max(4, Math.round(pr.top - 20)));
      const nav = document.getElementById('env-groups');
      return { inNav: !!(nav && el && nav.contains(el)), tag: el ? el.tagName + '#' + (el.id || '') : 'null' };
    });
    check('⑦ 组导航不挡「面板顶边-20px、视口中心」的点击点（mobile-panel-guard 验收处）',
      !cover.inNav, `命中 ${cover.tag}`);

    /* ⑦′ 导航贴面板顶边之上 6px（稳定态量，避开 transform 过渡）：
       下沿 = 面板顶 - 6；左缘对齐面板左缘（2026-12-08 修 place() 读 rect 的 bug 后的回归） */
    const anchor = await page.evaluate(() => {
      const n = document.getElementById('env-groups').getBoundingClientRect();
      const p = document.querySelector('#env .drawer-content').getBoundingClientRect();
      return { gap: Math.round(p.top - n.bottom), dx: Math.round(n.left - p.left),
               nav: [Math.round(n.top), Math.round(n.bottom)], panelTop: Math.round(p.top) };
    });
    check('⑦′ 组导航下沿 = 面板顶 −6px（稳定态，不吃 transform）',
      anchor.gap === 6, `间隙 ${anchor.gap}px（导航 ${anchor.nav.join('~')}，面板顶 ${anchor.panelTop}）`);
    check('⑦″ 组导航左缘对齐面板左缘（±1px）',
      Math.abs(anchor.dx) <= 1, `左缘差 ${anchor.dx}px`);

    /* ④′ 导航不进内容流：scrollH 与"禁用导航"时相等 */
    const flow = await page.evaluate(() => {
      const cont = document.querySelector('#env .drawer-content');
      const nav = document.getElementById('env-groups');
      const withNav = cont.scrollHeight - cont.clientHeight;
      const prev = nav.style.display;
      nav.style.display = 'none';
      const withoutNav = cont.scrollHeight - cont.clientHeight;
      nav.style.display = prev;
      return { withNav, withoutNav, clientH: cont.clientHeight };
    });
    check('④′ 组导航不进内容流（有无导航时 scrollH-clientH 相同）',
      flow.withNav === flow.withoutNav, `${flow.withNav} vs ${flow.withoutNav}（clientH=${flow.clientH}）`);

    /* ⑧ 白天逐字节：描边与 8 行行高 */
    const day = await page.evaluate(() => {
      const cont = document.querySelector('#env .drawer-content');
      const cs = getComputedStyle(cont);
      const rows = [...document.querySelectorAll('#env .row')].map(r => Math.round(r.getBoundingClientRect().height));
      return { border: cs.borderTopColor, rows };
    });
    check('⑧ 白天面板外框描边 = 改动前 rgba(96,72,48,.55)',
      day.border === 'rgba(96, 72, 48, 0.55)', `border-top-color=${day.border}（期望 ${DAY_BORDER}）`);
    check('⑧b 白天 8 行行高 = 改动前 46/28/27/27/27/28/27/27（±0）',
      JSON.stringify(day.rows) === JSON.stringify(DAY_ROW_H),
      `实测 ${day.rows.join('/')}，期望 ${DAY_ROW_H.join('/')}`);

    /* ⑤ 点"留影"后该行落在面板可视区 */
    await page.evaluate(() => {
      const sp = [...document.querySelectorAll('#env-groups span')].find(s => s.dataset.g === 'out');
      sp.click();
    });
    await sleep(900);            // smooth 滚动 + 1.2s 高亮，先等滚动停
    const at = await page.evaluate(() => {
      const cont = document.querySelector('#env .drawer-content').getBoundingClientRect();
      const row = document.querySelector('#env .row[data-group="out"]').getBoundingClientRect();
      const nav = document.getElementById('env-groups');
      const on = [...nav.querySelectorAll('span')].some(s => s.classList.contains('on'));
      return { rowTop: Math.round(row.top), rowBot: Math.round(row.bottom),
               contTop: Math.round(cont.top), contBot: Math.round(cont.bottom), on };
    });
    check('⑤ 点「留影」后该行落在面板可视区内',
      at.rowTop >= at.contTop - 1 && at.rowBot <= at.contBot + 1,
      `行 ${at.rowTop}~${at.rowBot}，面板 ${at.contTop}~${at.contBot}`);
    check('⑤b 点组导航后该 span 有 .on 高亮', at.on === true, `on=${at.on}`);

    /* ⑥ 负例：临时删掉一行的 data-group，判据①必须为假 */
    const neg = await page.evaluate(() => {
      const row = document.querySelector('#env .row[data-group="q"]');
      const was = row.dataset.group;
      row.removeAttribute('data-group');
      const rows = [...document.querySelectorAll('#env .row')];
      const ok = rows.length === 8 && rows.every(r => r.dataset.group &&
        ['env','scene','q','view','flower','out'].includes(r.dataset.group));
      row.setAttribute('data-group', was);        // 还原，别影响后续
      return ok;
    });
    check('⑥ 负例：删掉一个 data-group 后判据①为假（证明它不是恒绿）',
      neg === false, `负例判定 ok=${neg}`);

    if (errs.length) check('桌面 1440：零 pageerror', false, errs.slice(0, 2).join(' | '));
    await ctx.close();
  }

  /* ══ 390×844 触控档：一屏放得下 + 无横向溢出 ══ */
  {
    console.log('\n── 手机 390×844 ──');
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 1 });
    const page = await ctx.newPage();
    const errs = [];
    page.on('pageerror', e => errs.push(String(e && e.message || e)));
    await page.goto(base, { waitUntil: 'commit', timeout: scaleMs(240000) });
    await page.waitForFunction(() => !!window.__garden, null, { timeout: scaleMs(600000), polling: 500 });
    await page.waitForFunction(() => window.__garden && document.getElementById('loading').classList.contains('done'),
      null, { timeout: scaleMs(600000), polling: 500 });
    await sleep(900);
    await openPanel(page);

    const fit = await page.evaluate(() => {
      const cont = document.querySelector('#env .drawer-content');
      const nav = document.getElementById('env-groups');
      const nr = nav.getBoundingClientRect();
      const pr = cont.getBoundingClientRect();
      return {
        over: cont.scrollHeight - cont.clientHeight,
        scrollH: cont.scrollHeight, clientH: cont.clientHeight,
        navInViewport: nr.left >= 0 && nr.right <= innerWidth && nr.top >= 0,
        navRight: Math.round(nr.right), vw: innerWidth,
        overflowRight: +(pr.right - innerWidth).toFixed(1),
      };
    });
    check('④ 390×844 展开后一屏放得下（scrollH-clientH ≤ 2，与改动前一致）',
      fit.over <= 2, `scrollH=${fit.scrollH} clientH=${fit.clientH}（超出 ${fit.over}px）`);
    check('④b 390 档组导航整块收在视口内（left≥0、right≤innerWidth）',
      fit.navInViewport, `右缘 ${fit.navRight} / 视口 ${fit.vw}`);
    check('④c 390 档面板仍不横向溢出视口', fit.overflowRight <= 0, `右缘超出 ${fit.overflowRight}px`);

    /* 手机档也真点一下"环境"组，确认可点、且面板不因此收起 */
    const tap = await page.evaluate(() => {
      const sp = [...document.querySelectorAll('#env-groups span')].find(s => s.dataset.g === 'env');
      sp.click();
      return document.getElementById('env').classList.contains('expanded');
    });
    check('②d 手机档点组导航后面板保持展开（在 #env 内，不触发"点面板外收起"）', tap === true, `expanded=${tap}`);

    if (errs.length) check('手机 390：零 pageerror', false, errs.slice(0, 2).join(' | '));
    await ctx.close();
  }

  /* ══ 320×640：无横向溢出（最窄档） ══ */
  {
    console.log('\n── 最窄 320×640 ──');
    const ctx = await browser.newContext({ viewport: { width: 320, height: 640 }, isMobile: true, hasTouch: true, deviceScaleFactor: 1 });
    const page = await ctx.newPage();
    await page.goto(base, { waitUntil: 'commit', timeout: scaleMs(240000) });
    await page.waitForFunction(() => !!window.__garden, null, { timeout: scaleMs(600000), polling: 500 });
    await page.waitForFunction(() => window.__garden && document.getElementById('loading').classList.contains('done'),
      null, { timeout: scaleMs(600000), polling: 500 });
    await sleep(900);
    await openPanel(page);
    const r = await page.evaluate(() => {
      const cont = document.querySelector('#env .drawer-content').getBoundingClientRect();
      const nav = document.getElementById('env-groups').getBoundingClientRect();
      return {
        docOverflow: +(document.documentElement.scrollWidth - innerWidth).toFixed(1),
        panelOver: +(cont.right - innerWidth).toFixed(1),
        navOver: +(nav.right - innerWidth).toFixed(1),
      };
    });
    check('③ 320×640 无横向溢出（文档 / 面板 / 组导航三者）',
      r.docOverflow <= 0 && r.panelOver <= 0 && r.navOver <= 0,
      `文档 ${r.docOverflow} · 面板 ${r.panelOver} · 导航 ${r.navOver}`);
    await ctx.close();
  }

  await browser.close();
  server.close();
  const failed = results.filter(r => !r.ok);
  console.log(`\n[panel-groups-guard] ${failed.length ? 'FAILED' : 'ALL PASS'}（${results.length} 项，${((Date.now() - t0) / 1000).toFixed(1)}s）`);
  if (failed.length){ console.log('失败项：'); failed.forEach(f => console.log('  · ' + f.name + (f.detail ? ' — ' + f.detail : ''))); }
  process.exit(failed.length ? 1 : 0);
})().catch(e => { console.error('[panel-groups-guard] 崩溃:', e); process.exit(2); });
