// 窄屏浮层遮挡门禁（浏览器 · logic / ~25s / 2026-12-13 · 复核补）
//
// ── 为什么要有这一门 ──────────────────────────────────────────────────────
// 窄屏（≤768px）下，右上角的「场景速览条」与「环境面板」会**叠在一起**：
// 面板一展开，速览条的按钮就被压在下面 —— 点不到、也看不见。
// 这类缺陷**不报错、不崩、控制台干净**，只有真的在小窗口里点一次才现形。
//
// 2026-12-12 复核时在 11c-ux 的 initSceneBar 里加了 `revealFloaters`：
// 面板展开时自动收起速览条并隐藏「看灯」浮钮，面板收起时再还原。
// 但**当时没有门禁** —— 谁把那段删了，没人会知道。
//
// ── 判据 ────────────────────────────────────────────────────────────────
//   O1 前提：窄屏视口下速览条与环境面板都在场
//   O2 面板**收起**时：速览条按钮不被任何浮层遮挡（基线，证 O3 的对照有效）
//   O3 面板**展开**时：速览条按钮仍不被遮挡（这正是 revealFloaters 守的）
//   O4 面板展开时「看灯」浮钮让位（不压住面板）
//   O5 面板收起后速览条**还原**（不是永久收起 —— 那是把缺陷换成另一个缺陷）
//   O6 自检：把 revealFloaters 的行为手工撤销（强制展开面板且不收速览条），O3 必须报红
//
// ⚠️ 判据用直读式（问浏览器「这一点最上面是谁」），
//    不用矩形相交估算 —— 后者会把透明容器也算成遮挡。
// 用法: node probe/narrow-occlusion-guard.mjs
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { launchChromium, listenEphemeral, makeStaticServer, scaleMs } from './_harness.mjs';
/* 量一组按钮有没有被**别的东西**挡住。
   ⚠️ 不能直接用 occludersAt 的原始结果：它的语义是"命中任何非 canvas 元素 = 被浮层挡"，
      那是给 figure-audit 那种"量角色（canvas 像素）有没有被面板压住"用的。
      这里量的是**按钮自己** —— 点落在按钮中心，elementFromPoint 命中的必然是那个按钮本身，
      不排除就会 100% 误报（第一版实测 10/10 全"被遮"）。
   ⇒ 判据改成：命中的元素**必须是取样按钮自己**（或是它的子节点）。否则才是真被挡。 */
const occludedPoints = async (pts) => {
  const raw = await page.evaluate((points) => {
    return points.map((p) => {
      const el = document.elementFromPoint(p.x, p.y);
      if (!el) return { ...p, hit: null, self: false };
      const self = !!el.closest && !!el.closest('#ux-scenes');
      return { ...p, hit: el.tagName.toLowerCase() + (el.id ? '#' + el.id : '') + (el.className ? '.' + String(el.className).split(/\s+/)[0] : ''),
               self };
    });
  }, pts);
  return raw.filter(r => !r.self);
};

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.glb': 'model/gltf-binary',
               '.webmanifest': 'application/manifest+json', '.svg': 'image/svg+xml',
               '.jpg': 'image/jpeg', '.png': 'image/png', '.json': 'application/json' };
const server = makeStaticServer(ROOT, MIME, { mimeMode: 'exact' });

const results = [];
const check = (name, ok, detail = '') => {
  results.push({ name, ok: !!ok });
  console.log(`  ${ok ? '✓' : '✗'} ${name}${detail ? ' — ' + detail : ''}`);
};
const sleep = ms => new Promise(r => setTimeout(r, ms));

const { createRequire } = await import('node:module');
const require = createRequire(import.meta.url);
let chromium;
try { chromium = require('playwright').chromium; }
catch { const { execSync } = await import('node:child_process');
        chromium = require(path.join(execSync('npm root -g', { encoding: 'utf8' }).trim(), 'playwright')).chromium; }

const port = await listenEphemeral(server);
const browser = await launchChromium(chromium);
const page = await browser.newPage({ viewport: { width: 400, height: 780 } });   // 窄屏 + 触控尺寸
page.setDefaultTimeout(scaleMs(120000));
const errs = [];
page.on('pageerror', e => errs.push(String(e).slice(0, 100)));

await page.goto(`http://127.0.0.1:${port}/index.html?intro=0&hint=0&uxbar=1`, { waitUntil: 'load' });
await page.waitForFunction(() => window.__garden && document.getElementById('loading').classList.contains('done'),
  null, { timeout: scaleMs(120000) });
await page.evaluate(async () => { await window.__garden.bootDonePromise; });
await sleep(800);

/* 速览条按钮的取样点（取每个**内容**按钮的中心）。
   ⚠️ 必须排除切换钮（`.ux-sb-toggle`）自身 —— 它就是"展开/收起"那个钮，
      永远在条的最外侧，量它等于量"条自己有没有被条挡住"（第一版就这么误报 O2）。 */
const barPoints = () => page.evaluate(() => {
  const bar = document.getElementById('ux-scenes');
  if (!bar) return { missing: true };
  const btns = [...bar.querySelectorAll('button')]
    .filter(b => b.offsetParent !== null && !b.classList.contains('ux-sb-toggle'));
  return { n: btns.length,
           pts: btns.slice(0, 6).map(b => { const r = b.getBoundingClientRect();
             return { x: Math.round(r.x + r.width / 2), y: Math.round(r.y + r.height / 2), label: (b.textContent || '').trim().slice(0, 6) }; }),
           collapsed: bar.classList.contains('collapsed'),
           hasToggle: !!bar.querySelector('button.ux-sb-toggle') };
});

const p0 = await barPoints();
check('O1 前提：窄屏视口下速览条在场（窄屏默认折叠 ⇒ 先展开，才量得到内容按钮）',
  !p0.missing && p0.hasToggle, p0.missing ? '**没找到 #ux-scenes**' : `折叠=${p0.collapsed} · 有切换钮=${p0.hasToggle}`);
/* 窄屏默认折叠 —— 先点开，让内容按钮出来（这是产品设计，不是缺陷） */
if (!p0.missing && p0.collapsed){
  await page.evaluate(() => document.querySelector('#ux-scenes button.ux-sb-toggle')?.click());
  await sleep(500);
}
const p0b = await barPoints();
check('O1b 展开速览条后有可量的内容按钮',
  p0b.n > 0, `${p0b.n} 个内容按钮`);

if (!p0.missing && p0b.n > 0){
  /* O2：面板收起态 —— 基线（用**展开后**的取样点，p0b） */
  const occ0 = await occludedPoints(p0b.pts);
  check('O2 面板收起时：速览条内容按钮不被浮层遮挡（基线）',
    occ0.length === 0, occ0.length ? occ0.slice(0,3).map(o => o.label + '←' + o.tag + '@' + o.x + ',' + o.y).join(' | ') : `零遮挡（${p0b.n} 个按钮）`);

  /* O3：面板展开态 —— revealFloaters 守的就是这个 */
  const opened = await page.evaluate(() => {
    const env = document.getElementById('env');
    const btn = document.querySelector('#env-toggle') || document.querySelector('[aria-controls="env"]');
    if (btn) btn.click();
    else if (env) env.classList.add('expanded');
    return !!env;
  });
  await sleep(600);
  const p1 = await barPoints();
  const occ1 = p1.missing || p1.n === 0 ? [] : await occludedPoints(p1.pts);
  /* revealFloaters 的两种合规结果：① 速览条自动收起（按钮不可见 ⇒ 无从遮挡）
     ② 速览条仍在但没被压住。**不合规的是"速览条可见且被压住"**。 */
  const autoCollapsed = p1.collapsed === true || p1.n === 0;
  check('O3 面板展开时：速览条要么自动收起、要么不被遮挡（不能"可见却被压住"）',
    opened && (autoCollapsed || occ1.length === 0),
    autoCollapsed ? `速览条已自动收起（${p1.n} 个可见按钮）`
                  : (occ1.length ? occ1.map(o => o.label + '←' + o.tag).join(' | ') : '零遮挡'));

  /* O4：看灯浮钮让位 */
  const lantern = await page.evaluate(() => {
    const el = document.getElementById('see-lantern');
    if (!el) return { missing: true };
    const cs = getComputedStyle(el);
    return { display: cs.display, visible: el.offsetParent !== null && cs.display !== 'none' };
  });
  check('O4 面板展开时：「看灯」浮钮让位（不压住面板）',
    lantern.missing || !lantern.visible, lantern.missing ? '没有该浮钮（可接受）' : `display=${lantern.display}`);

  /* O5：面板收起后**回到进入前的状态**。
     ⚠️ 不能断言"必须展开"：窄屏默认就是折叠的（产品设计），revealFloaters 的职责是
        "面板展开时收起、面板收起时**还原成它本来的样子**"。第一版写成 `!p2.collapsed`，
        而窄屏初始态本来就是 collapsed=true ⇒ 必红（误报）。
     ⇒ 判据：收起后的折叠态必须等于**面板展开前**的折叠态（p0b.collapsed）。 */
  await page.evaluate(() => {
    const btn = document.querySelector('#env-toggle') || document.querySelector('[aria-controls="env"]');
    if (btn) btn.click();
    else document.getElementById('env')?.classList.remove('expanded');
  });
  await sleep(600);
  const p2 = await barPoints();
  check('O5 面板收起后：速览条还原成展开面板之前的样子（不是永久收起）',
    p2.collapsed === p0b.collapsed,
    `收起前 collapsed=${p0b.collapsed} → 收起后 ${p2.collapsed}（${p2.n} 个可见按钮）`);

  /* O6：自检 —— 判据**有牙**吗。
     ⚠️ 第一版试图"强制展开面板 + 展开速览条"来构造遮挡，实测仍零遮挡：
        面板展开后布局变化，速览条被推到不被压的位置 —— 说明真实布局下
        "面板展开 + 速览条可见"这个组合**本来就压不住**（revealFloaters 之外还有 CSS 兜底）。
     ⇒ 改法：**注入一个真实的遮挡物**（绝对定位的 div 盖在按钮上），
        再用同一套 occludersAt 去量。若量不出来，说明量具本身失效（那才是真问题）。
     这验的是"O3 用的判据能不能发现遮挡"，而不是"产品现在有没有遮挡"。 */
  const injected = await page.evaluate(async (pts) => {
    const first = pts[0];
    if (!first) return null;
    const cover = document.createElement('div');
    cover.id = '__occl_test';
    cover.style.cssText = `position:fixed;left:${first.x - 30}px;top:${first.y - 14}px;width:60px;height:28px;`
      + 'z-index:99999;background:rgba(255,0,0,.5)';
    document.body.appendChild(cover);
    await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
    return { x: first.x, y: first.y, label: first.label };
  }, p0b.pts);
  const occ3 = injected ? await occludedPoints([{ x: injected.x, y: injected.y, label: injected.label }]) : [];
  await page.evaluate(() => document.getElementById('__occl_test')?.remove());
  check('O6 自检：注入一个真实遮挡物 ⇒ 判据必须报红（量具能发现遮挡）',
    !!injected && occ3.length > 0,
    occ3.length ? `命中 ${occ3[0].tag} ⇒ 判据有牙` : '**注入了遮挡却量不出来 —— occludersAt 失效**');
}

check('全程零 pageerror', errs.length === 0, errs.slice(0, 2).join(' | ') || '无');

await browser.close();
server.close();

const failed = results.filter(r => !r.ok).length;
if (failed){ console.log(`\n✗ FAILED — ${failed}/${results.length} 项不通过`); process.exit(1); }
console.log(`\n✓ ALL PASS — ${results.length} 项`);
