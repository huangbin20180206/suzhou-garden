// 小白引导门禁：node probe/hint-guard.mjs
//
// 守的是 polish14 那批「小白引导」—— 它们此前在 58 道门禁里**零自动覆盖**。
//
// 为什么需要它：这些提示全都挂在 `if (PROBE_DRIVEN) return` 后面（门禁是 webdriver，
// 于是永远不会弹）。好处是不干扰别的门禁的时序与像素；坏处是四条功能**坏了没人知道**：
//   ① M2 停留提示明信片  ② M5 首次交互提示音景  ③ M3 到访字幕  ④ V4 池水邀请
// 判据用它们**自己写的 localStorage 键**，不是截图也不是 toast 文本 ——
// toast 只活几秒，轮询容易漏；键是它们留下的持久证据。
//
// 本门用 `?hint=1`（HINT_FORCE）打开旁路，再用 `?hintshoot=1500` 把 M2 的 25s 压到 1.5s。
// 同时验**反向对照**：不带 `?hint=1` 时一条都不能弹（否则会污染量像素的门禁）。
//
// 不测 ④ 池水邀请的"必弹"：它挂在开场运镜结束之后（~18s），而引导/运镜互相抢时序。
// ④ 的存在性由源码静态断言兜住（见本文件第 4 组），运行期只验它**在门禁下不弹**。
import path from 'node:path';
import fs from 'node:fs';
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

(async () => {
  const port = await listenEphemeral(server);
  const { chromium } = loadPlaywright();
  const browser = await launchChromium(chromium);

  /* ── 0. 源码静态：四条旁路都得真的接上（运行期只验得了两条） ──
     这组是"存在性"断言，替代跑 18 秒运镜去等池水邀请的做法。 */
  const srcUx = fs.readFileSync(path.join(ROOT, 'src', '11c-ux.js'), 'utf8');
  // 2026-12-18 批四十二：池水邀请闸口随「首次引导」簇原样搬去 11h-guide.js（原 11-loop.js），存在性断言改读新家。
  const srcLoop = fs.readFileSync(path.join(ROOT, 'src', '11h-guide.js'), 'utf8');
  check('M2/M5 的 PROBE_DRIVEN 闸口带 ?hint=1 旁路',
    /if \(PROBE_DRIVEN && !HINT_FORCE\) return;/.test(srcUx));
  check('M3 到访字幕的闸口带 ?hint=1 旁路',
    /VISIT_CAPTION\[ph\] && \(!PROBE_DRIVEN \|\| HINT_FORCE\)/.test(srcUx));
  check('V4 池水邀请的闸口带 ?hint=1 旁路',
    /VIEWER_OFF \|\| \(PROBE_DRIVEN && !HINT_FORCE\)/.test(srcLoop));
  check('旁路常量与超时缩短常量都在 00c-ux（跨模块只此一份）',
    fs.readFileSync(path.join(ROOT, 'src', '00c-ux.js'), 'utf8')
      .match(/export const HINT_FORCE[\s\S]*export const HINT_SHOT_MS/));

  /* ── 1. 带 ?hint=1&hintshoot=1500：M2 必须真的落键 ── */
  const page = await browser.newPage({ viewport: { width: 900, height: 600 } });
  const pageErrors = [];
  page.on('pageerror', e => pageErrors.push(String(e && e.message || e)));
  console.log(`\n[hint-guard] http://127.0.0.1:${port}/index.html?hint=1&hintshoot=1500`);
  await page.goto(`http://127.0.0.1:${port}/index.html?hint=1&hintshoot=1500`, { waitUntil: 'load' });
  await page.waitForFunction(
    () => window.__garden && document.getElementById('loading').classList.contains('done'),
    null, { timeout: scaleMs(120000), polling: 300 });

  const driven = await page.evaluate(() => window.__garden && window.__garden.probeDriven);
  check('本门跑在自动化环境里（navigator.webdriver ⇒ probeDriven=true）', driven === true, String(driven));

  /* M2：等它落键（hintshoot=1500 ⇒ 2.5s 足够） */
  const m2 = await page.waitForFunction(
    () => { try { return localStorage.getItem('garden.hint.shot.v1'); } catch { return null; } },
    null, { timeout: scaleMs(15000), polling: 200 }).then(h => h.jsonValue()).catch(() => null);
  check('M2 停留提示：?hint=1 时 1.5s 后写下 garden.hint.shot.v1', m2 === '1', `读到=${JSON.stringify(m2)}`);

  /* M5：点一下画布（不是音景按钮）⇒ 400ms 后落键 */
  await page.mouse.click(450, 300);
  const m5 = await page.waitForFunction(
    () => { try { return localStorage.getItem('garden.hint.sound.v1'); } catch { return null; } },
    null, { timeout: scaleMs(10000), polling: 200 }).then(h => h.jsonValue()).catch(() => null);
  check('M5 音景提示：?hint=1 时首次点击后写下 garden.hint.sound.v1', m5 === '1', `读到=${JSON.stringify(m5)}`);

  check('整个过程零 pageerror', pageErrors.length === 0, pageErrors.slice(0, 2).join(' | '));
  await page.close();

  /* ── 2. 反向对照：不带 ?hint=1 时一条都不能弹 ──
     这不是多余的一步：如果旁路写反了（默认放行），M2/M5 会在**每一道门禁**里弹 toast，
     按文本数 toast 的 feedback-guard、按像素采样的 mist-guard 立刻假红。 */
  const page2 = await browser.newPage({ viewport: { width: 900, height: 600 } });
  await page2.goto(`http://127.0.0.1:${port}/index.html?hintshoot=1500`, { waitUntil: 'load' });
  await page2.waitForFunction(
    () => window.__garden && document.getElementById('loading').classList.contains('done'),
    null, { timeout: scaleMs(120000), polling: 300 });
  await page2.mouse.click(450, 300);
  await sleep(3000);
  const rev = await page2.evaluate(() => {
    const g = k => { try { return localStorage.getItem(k); } catch { return null; } };
    return { shot: g('garden.hint.shot.v1'), sound: g('garden.hint.sound.v1') };
  });
  await page2.close();
  check('反向对照：不带 ?hint=1 时 M2 一条都不弹（不污染其它门禁）', rev.shot === null, `shot=${JSON.stringify(rev.shot)}`);
  check('反向对照：不带 ?hint=1 时 M5 一条都不弹（不污染其它门禁）', rev.sound === null, `sound=${JSON.stringify(rev.sound)}`);

  /* ── 3. ?viewer=0 逃生口：贴着 polish13 的口径，M 线一条都不该弹 ──
     （VIEWER_ON=false 时 M2/M5 整段不装；这一条同时守住"逃生口没被 HINT_FORCE 绕过"） */
  const page3 = await browser.newPage({ viewport: { width: 900, height: 600 } });
  await page3.goto(`http://127.0.0.1:${port}/index.html?hint=1&hintshoot=1500&viewer=0`, { waitUntil: 'load' });
  await page3.waitForFunction(
    () => window.__garden && document.getElementById('loading').classList.contains('done'),
    null, { timeout: scaleMs(120000), polling: 300 });
  await page3.mouse.click(450, 300);
  await sleep(3000);
  const off = await page3.evaluate(() => {
    const g = k => { try { return localStorage.getItem(k); } catch { return null; } };
    return { shot: g('garden.hint.shot.v1'), sound: g('garden.hint.sound.v1') };
  });
  await page3.close();
  check('?viewer=0 逃生口优先：即使 ?hint=1，M2/M5 也不装',
    off.shot === null && off.sound === null, JSON.stringify(off));

  await browser.close();
  await new Promise(r => server.close(r));

  const failed = results.filter(r => !r.ok);
  console.log(`\n[hint-guard] ${failed.length ? 'FAILED' : 'ALL PASS'}（${results.length} 项，${failed.length} 失败）`);
  process.exit(failed.length ? 1 : 0);
})().catch(e => { console.error('[hint-guard] 崩溃：', e); process.exit(1); });
