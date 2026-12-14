// 园签门禁（浏览器 · logic / ~40s / 2026-12-14 · polish22）
//
// ── 为什么要有这一门 ──────────────────────────────────────────────────────
// 园签（src/11f-yuanqian.js）的按钮全是**代理**：点它 = 点原面板里同 data-* 的那枚按钮。
// 这样不重写逻辑，但有一个静默失效方式 —— 原面板改了一个 data-v / data-act，
// 园签上那枚按钮就被藏掉（找不到原按钮 ⇒ hidden），不报错、不崩，现场才发现"少了个按钮"。
// 另外三件同样不报错的事：代理点了没生效、状态（on / 置灰）回读断了、窄屏两层面板叠在一起。
//
// ── 判据 ────────────────────────────────────────────────────────────────
//   Y1 前提：?yq=1 下园签挂上，六个入口（导赏/时令/观景/雅事/留影/设置）都在
//   Y2 六张卡逐张打开：每枚代理都找得到原面板按钮（missing 为空），且至少有代理（量具不空转）
//   Y3 代理真生效：时令卡点「冬」⇒ 原面板「冬」亮、园签「冬」也亮（状态回读）
//   Y4 互斥置灰回读：冬季下园签「狂风暴雨」带 aria-disabled（与原按钮同一份真相）
//   Y5 园图点「马厩」⇒ 相机真的飞了（选最远的一点：默认机位就在远香堂前，点远香堂位移本来就小）（位置变化 > 1m）
//   Y6 导赏一键 ⇒ 演示开（demoState.on）且园签隐藏；停演示后园签回来
//   Y7 桌面：园签五个入口中心点不被任何浮层遮挡（elementFromPoint 直读，命中须是园签自己）
//   Y8 窄屏：原面板展开 ⇒ 园签让位（不可见）；收起 ⇒ 回来
//   Y9 自检①：把原面板「冬」的 data-v 改掉 ⇒ Y2 的判据必须报出 missing（判据有牙）
//   Y10 自检②：在入口上注入遮挡物 ⇒ Y7 的判据必须报红
//   Y11 逃生口：?panel=classic&yq=1 ⇒ 不挂园签
//   Y12 全程零 pageerror
//   Y13 园图池形中心与场景池心对齐（世界 z=3）
//   Y14 园图花圃点位对应独立机位，点击启动飞行
//
// 用法: node probe/yuanqian-guard.mjs
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { launchChromium, listenEphemeral, makeStaticServer, scaleMs } from './_harness.mjs';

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
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
page.setDefaultTimeout(scaleMs(120000));
const errs = [];
page.on('pageerror', e => errs.push(String(e).slice(0, 100)));

await page.goto(`http://127.0.0.1:${port}/index.html?intro=0&hint=0&yq=1`, { waitUntil: 'load' });
await page.waitForFunction(() => window.__garden && document.getElementById('loading').classList.contains('done'),
  null, { timeout: scaleMs(120000) });
await page.evaluate(async () => { await window.__garden.bootDonePromise; window.__garden.tourStop?.(); });
await sleep(800);

const st0 = await page.evaluate(() => window.__garden.yuanqianState?.() || null);
check('Y1 前提：?yq=1 下园签挂上，六个入口都在',
  st0 && st0.on && ['tour', 'time', 'view', 'joy', 'shot', 'more'].every(t => st0.tabs.includes(t)),
  st0 ? `tabs=${st0.tabs.join(',')}` : '**__garden.yuanqianState 不存在**');

const CARDS = ['tour', 'time', 'view', 'joy', 'shot', 'more'];
const sweep = () => page.evaluate((cards) => {
  const out = {};
  for (const c of cards){ window.__garden.yuanqianOpen(c); const s = window.__garden.yuanqianState(); out[c] = { n: s.proxies, missing: s.missing }; }
  return out;
}, CARDS);
const sw = await sweep();
const miss = Object.entries(sw).flatMap(([c, v]) => v.missing.map(m => c + ':' + m));
const empty = Object.entries(sw).filter(([c, v]) => c !== 'view' && v.n === 0).map(([c]) => c);
check('Y2 六张卡的代理都找得到原面板按钮（且每张卡确有代理）',
  miss.length === 0 && empty.length === 0,
  miss.length ? '缺：' + miss.slice(0, 4).join(' | ') : empty.length ? '空卡：' + empty.join(',') : Object.entries(sw).map(([c, v]) => `${c}${v.n}`).join(' '));

/* Y13：池形从局部坐标映射到世界坐标后，中心必须落在池塘的 z=3。 */
const poolMap = await page.evaluate(() => {
  window.__garden.yuanqianOpen('view');
  const d = document.querySelector('#yq .yq-map path.yq-pond')?.getAttribute('d') || '';
  const nums = (d.match(/-?\d+(?:\.\d+)?/g) || []).map(Number);
  const ys = nums.filter((_, i) => i % 2 === 1);
  return ys.length ? { center: (Math.min(...ys) + Math.max(...ys)) / 2 } : null;
});
check('Y13 园图池形中心与场景池心对齐（z=3）',
  !!poolMap && Math.abs(poolMap.center - 3) < 0.05, JSON.stringify(poolMap));

/* Y14：花圃点位必须映射到花圃机位，点击后实际启动飞行。 */
const gardenMap = await page.evaluate(() => {
  window.__garden.yuanqianOpen('view');
  const pin = [...document.querySelectorAll('#yq .pin')].find(e => /花圃/.test(e.getAttribute('aria-label') || ''));
  const vp = window.__garden.VIEWPOINTS.find(v => v.id === 'flowerGarden');
  pin?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
  return { pin: !!pin, button: !!document.querySelector('#env button[data-view="flowerGarden"]'),
    vp: vp && [vp.target.x, vp.target.z], flight: window.__garden.camFlyState().on };
});
check('Y14 园图「花圃」点位命中专属机位并启动飞行',
  gardenMap.pin && gardenMap.button && !!gardenMap.vp && Math.abs(gardenMap.vp[0] - 40) < 0.1
    && Math.abs(gardenMap.vp[1] + 13) < 0.2 && gardenMap.flight, JSON.stringify(gardenMap));

/* Y3/Y4：时令卡点「冬」 */
const y3 = await page.evaluate(async () => {
  window.__garden.yuanqianOpen('time');
  const p = [...document.querySelectorAll('#yq button.yq-b')].find(b => b.textContent === '冬');
  if (!p) return { missing: true };
  p.click();
  await new Promise(r => setTimeout(r, 900));
  const orig = document.querySelector('#env button[data-axis="season"][data-v="winter"]');
  const storm = [...document.querySelectorAll('#yq button.yq-b')].find(b => b.textContent === '狂风暴雨');
  return { origOn: !!orig && orig.classList.contains('on'), proxyOn: p.classList.contains('on'),
           stormDis: !!storm && storm.getAttribute('aria-disabled') === 'true',
           origStormDis: document.querySelector('#env button[data-axis="weather"][data-v="storm"]')?.getAttribute('aria-disabled') === 'true' };
});
check('Y3 代理真生效：点园签「冬」⇒ 原面板「冬」亮、园签「冬」也亮',
  !y3.missing && y3.origOn && y3.proxyOn, JSON.stringify(y3));
check('Y4 互斥置灰回读：冬季下园签「狂风暴雨」与原按钮同为 aria-disabled',
  !y3.missing && y3.origStormDis && y3.stormDis, `原=${y3.origStormDis} 园签=${y3.stormDis}`);
await page.evaluate(() => document.querySelector('#env button[data-axis="season"][data-v="summer"]')?.click());

/* Y5：园图点马厩 —— 判"飞行真的起了、飞完真的到了"，不按墙钟等（软渲染下帧慢，飞行按仿真秒走） */
const y5a = await page.evaluate(() => {
  window.__garden.yuanqianOpen('view');
  window.__y5p0 = window.__garden.camera.position.clone();
  const g = [...document.querySelectorAll('#yq .pin')].find(e => /马厩/.test(e.getAttribute('aria-label') || ''));
  if (!g) return { missing: true };
  g.dispatchEvent(new MouseEvent('click', { bubbles: true }));
  return { pins: document.querySelectorAll('#yq .pin').length, on: window.__garden.camFlyState().on };
});
let landed = false;
if (!y5a.missing){
  try { await page.waitForFunction(() => !window.__garden.camFlyState().on, null, { timeout: scaleMs(60000) }); landed = true; } catch {}
}
const y5 = y5a.missing ? y5a : { ...y5a, landed,
  moved: await page.evaluate(() => +window.__garden.camera.position.distanceTo(window.__y5p0).toFixed(2)) };
check('Y5 园图点「马厩」⇒ 飞行起了、飞完了、相机真到了（位移 > 1m）', !y5.missing && y5.on && y5.landed && y5.moved > 1, JSON.stringify(y5));

/* Y6：导赏一键 */
const y6 = await page.evaluate(async () => {
  window.__garden.yuanqianOpen('tour');
  const hero = document.querySelector('#yq button.yq-hero');
  if (!hero) return { missing: true };
  hero.click();
  await new Promise(r => setTimeout(r, 600));
  const on = window.__garden.demoState().on;
  const hidden = getComputedStyle(document.getElementById('yq')).display === 'none';
  window.__garden.demoStop();
  await new Promise(r => setTimeout(r, 400));
  const back = getComputedStyle(document.getElementById('yq')).display !== 'none';
  return { on, hidden, back };
});
check('Y6 导赏一键 ⇒ 演示开、园签让位；停演示后园签回来', !y6.missing && y6.on && y6.hidden && y6.back, JSON.stringify(y6));

/* Y7 / Y10：入口不被遮挡 */
const tabPts = () => page.evaluate(() => [...document.querySelectorAll('#yq .yq-tab')].map(b => {
  const r = b.getBoundingClientRect(); return { x: Math.round(r.x + r.width / 2), y: Math.round(r.y + r.height / 2), label: b.textContent.trim() };
}));
const occluded = (pts) => page.evaluate((pts) => pts.filter(p => {
  const el = document.elementFromPoint(p.x, p.y);
  return !(el && el.closest && el.closest('#yq .yq-bar'));
}).map(p => p.label + '←' + (document.elementFromPoint(p.x, p.y)?.id || document.elementFromPoint(p.x, p.y)?.tagName || 'null')), pts);
await page.evaluate(() => { document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' })); });
await page.mouse.click(5, 360);   // 点卡外收卡
await sleep(300);
const pts = await tabPts();
const occ = await occluded(pts);
check('Y7 桌面：园签入口不被任何浮层遮挡', pts.length >= 6 && occ.length === 0, occ.length ? occ.join(' | ') : `${pts.length} 个入口零遮挡`);
await page.evaluate((p) => { const d = document.createElement('div'); d.id = '__yq_cover';
  d.style.cssText = `position:fixed;left:${p.x - 20}px;top:${p.y - 15}px;width:40px;height:30px;z-index:99999;background:rgba(255,0,0,.5)`;
  document.body.appendChild(d); }, pts[0]);
const occSelf = await occluded([pts[0]]);
await page.evaluate(() => document.getElementById('__yq_cover')?.remove());
check('Y10 自检②：注入遮挡物 ⇒ Y7 判据必须报红', occSelf.length === 1, occSelf.join('') || '**注入了遮挡却量不出来**');

/* Y9：自检① —— 改掉原按钮的 data-v，missing 必须报出来 */
const y9 = await page.evaluate(() => {
  const b = document.querySelector('#env button[data-axis="season"][data-v="winter"]');
  if (!b) return { missing: true };
  b.dataset.v = '__mut';
  window.__garden.yuanqianOpen('shot'); window.__garden.yuanqianOpen('time');
  const m = window.__garden.yuanqianState().missing;
  b.dataset.v = 'winter';
  return { m };
});
check('Y9 自检①：原面板「冬」data-v 被改 ⇒ Y2 判据必须报 missing',
  !y9.missing && y9.m.some(s => /winter/.test(s)), JSON.stringify(y9));

/* Y8：窄屏让位 */
await page.setViewportSize({ width: 400, height: 780 });
await sleep(800);
const y8 = await page.evaluate(async () => {
  const yq = document.getElementById('yq');
  const vis = () => getComputedStyle(yq).display !== 'none' && yq.getBoundingClientRect().height > 0;
  const toggle = document.querySelector('#env .drawer-toggle');
  const env = document.getElementById('env');
  const before = vis();
  if (!env.classList.contains('expanded')) toggle?.click();
  await new Promise(r => setTimeout(r, 500));
  const open = env.classList.contains('expanded'), during = vis();
  toggle?.click();
  await new Promise(r => setTimeout(r, 500));
  return { before, open, during, after: vis() };
});
check('Y8 窄屏：原面板展开 ⇒ 园签让位；收起 ⇒ 回来', y8.before && y8.open && !y8.during && y8.after, JSON.stringify(y8));

/* Y11：逃生口 */
const page2 = await browser.newPage({ viewport: { width: 1280, height: 720 } });
page2.on('pageerror', e => errs.push(String(e).slice(0, 100)));
await page2.goto(`http://127.0.0.1:${port}/index.html?intro=0&hint=0&yq=1&panel=classic`, { waitUntil: 'load' });
await page2.waitForFunction(() => window.__garden && window.__garden.yuanqianState, null, { timeout: scaleMs(120000) });
const y11 = await page2.evaluate(() => ({ el: !!document.getElementById('yq'), on: window.__garden.yuanqianState().on, cls: document.documentElement.classList.contains('yq-on') }));
check('Y11 逃生口：?panel=classic ⇒ 不挂园签', !y11.el && !y11.on && !y11.cls, JSON.stringify(y11));

check('Y12 全程零 pageerror', errs.length === 0, errs.slice(0, 2).join(' | ') || '无');

await browser.close();
server.close();
const failed = results.filter(r => !r.ok).length;
if (failed){ console.log(`\n✗ FAILED — ${failed}/${results.length} 项不通过`); process.exit(1); }
console.log(`\n✓ ALL PASS — ${results.length} 项`);
