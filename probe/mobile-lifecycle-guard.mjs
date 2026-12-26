// @guards: src/11a-walk.js, src/00c-ux.js, src/11-loop.js
// 移动端生命周期浏览器门：node probe/mobile-lifecycle-guard.mjs
//
// ── 为什么要有这道门（2026-11-29 · polish4）─────────────────────────────────
// 步行摇杆 / 转头是"按下 → 移动 → 抬起"三段式，抬起一旦丢失（系统手势打断、切后台、旋转、
// 捕获丢失、多指）摇杆量就冻在最后一个值，人会自己一直走。cf253c1 补了兜底（?lifecycle=0 关），
// node 单测（walk-input-unit）用假 DOM 守逻辑；这道门在真 Chromium 的设备模拟下守接线：
//   设备：iPhone 13（390×844）、Pixel 7（412×915），isMobile + hasTouch，Chromium 内核模拟
//        （真 Safari / 真机见 docs/archive/MOBILE-DEVICE-CHECKLIST.md）。
//   触摸：走 CDP Input.dispatchTouchEvent —— 产生 pointerType='touch' 的真指针事件（含多点）。
//   用例（每台设备各跑一遍）：
//     ① 摇杆中途 touchCancel（→ pointercancel）：停止，不残留位移；随后新手指能再走
//     ② 切后台再回来（visibilitychange hidden + pagehide → pageshow + visible）：停止；回来能走能转头
//     ③ 横竖屏旋转（视口宽高互换 + orientationchange）：停止；旋转后能走能转头；无横向溢出
//     ④ 地址栏收放（只改高度 56px）：摇杆不被打断（新行为；?lifecycle=0 下旧行为会停）
//     ⑤ 双指：左走右看同时生效；第三指不扰动；全部抬起后不残留位移 / 转向
//     ⑥ 捕获丢失（页面内 releasePointerCapture → lostpointercapture）：停止，不残留
//   每步后：无横向溢出（scrollWidth ≤ innerWidth + 1）、无 pageerror。
// 判据口径："不残留" = 释放后 1.5s 内水平位移 < 1cm、yaw 变化 < 0.002rad；"能走" = 按住后
//   位移 > 0.25m（软渲染帧率低，轮询到 60s 为止，这是测量预算不是判据）。
//
// ⚠️ 本门在 polish4 只写未跑（沙箱无浏览器门）。首跑若有阈值问题，先单跑看数再调。
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { launchChromium, listenEphemeral, makeStaticServer, scaleMs } from './_harness.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const server = makeStaticServer(ROOT);
function loadPlaywright(){ const require = createRequire(import.meta.url); return require('playwright'); }
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const results = [];
const check = (name, ok, detail = '') => {
  results.push({ name, ok: !!ok, detail });
  console.log((ok ? '  ✓ ' : '  ✗ ') + name + (detail ? '  — ' + detail : ''));
};

/* CDP 多点触摸：touchMove / touchEnd 必须带上仍按着的全部点（协议要求） */
class Touch {
  constructor(cdp){ this.cdp = cdp; this.pts = new Map(); }
  list(){ return [...this.pts.entries()].map(([id, p]) => ({ id, x: p.x, y: p.y, radiusX: 4, radiusY: 4, force: 1 })); }
  async down(id, x, y){ this.pts.set(id, { x, y }); await this.cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: this.list() }); }
  async move(id, x, y){ this.pts.set(id, { x, y }); await this.cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: this.list() }); }
  async up(id){ this.pts.delete(id); await this.cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: this.list() }); }
  async cancel(){ if (!this.pts.size) return; this.pts.clear(); await this.cdp.send('Input.dispatchTouchEvent', { type: 'touchCancel', touchPoints: [] }); }
}

const readPose = (page) => page.evaluate(async () => {
  const { camera } = await import('/src/02-scene.js');
  const { HOOKS } = await import('/src/00-config.js');
  const { THREE } = await import('/vendor.js');
  const e = new THREE.Euler().setFromQuaternion(camera.quaternion, 'YXZ');
  const de = document.documentElement, state = HOOKS.walkState(), joy = document.getElementById('walk-joy');
  return { x: camera.position.x, z: camera.position.z, yaw: e.y, active: state.active,
    blocked: state.blocked, steps: state.steps, joyHidden: joy?.hidden ?? true, knobTransform: joy?.firstElementChild?.style.transform ?? '',
    overflow: Math.max(de.scrollWidth, document.body.scrollWidth) - innerWidth, w: innerWidth, h: innerHeight };
});
const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const dyaw = (a, b) => Math.abs(Math.atan2(Math.sin(a.yaw - b.yaw), Math.cos(a.yaw - b.yaw)));

/* 按住期间轮询，直到位移 / 转向超过阈值或 60s 预算耗尽 */
async function waitMoved(page, p0, { minDist = 0.25, minYaw = 0, budget = 60000 } = {}){
  const t0 = Date.now(); let p = p0;
  while (Date.now() - t0 < budget){
    await sleep(400); p = await readPose(page);
    if (dist(p, p0) >= minDist && dyaw(p, p0) >= minYaw) return { ok: true, p, before: p0 };
  }
  return { ok: false, p, before: p0 };
}
async function stillFor(page, ms = 1500){
  const a = await readPose(page); await sleep(ms); const b = await readPose(page);
  return { ok: dist(a, b) < 0.01 && dyaw(a, b) < 0.002, d: dist(a, b), y: dyaw(a, b), a, b };
}
const fmt = (s) => `Δ=${s.d.toFixed(4)}m Δyaw=${s.y.toFixed(4)} blocked=${s.b.blocked - s.a.blocked} steps=${s.b.steps - s.a.steps} joyHidden=${s.b.joyHidden}`;
const moveFmt = (m) => `Δ=${dist(m.before, m.p).toFixed(3)} blocked=${m.p.blocked - m.before.blocked} steps=${m.p.steps - m.before.steps} joyHidden=${m.p.joyHidden}`;

async function freshWalk(page){
  await page.evaluate(async () => {
    const { HOOKS } = await import('/src/00-config.js');
    if (HOOKS.walkState().active) HOOKS.walkExit();
    HOOKS.walk();
  });
  await sleep(300);
}

/* 摇杆起点：左半屏下部；转头：右半屏中部（判据按当前视口算，旋转后自动跟着变） */
const joyAt = (w, h) => ({ x: Math.round(w * 0.2), y: Math.round(h * 0.7) });
const lookAt = (w, h) => ({ x: Math.round(w * 0.75), y: Math.round(h * 0.45) });

async function pushJoy(page, t, id = 1){
  const p = await readPose(page); const j = joyAt(p.w, p.h);
  await t.down(id, j.x, j.y); await t.move(id, j.x, j.y - 20); await t.move(id, j.x, j.y - 45);
  const moved = await waitMoved(page, p);
  if (!moved.ok) console.log('    input-evidence ' + JSON.stringify({ before: p, after: moved.p }));
  return moved;
}
async function lookDrag(page, t, id = 2){
  const p = await readPose(page); const l = lookAt(p.w, p.h);
  await t.down(id, l.x, l.y);
  for (let i = 1; i <= 4; i++) await t.move(id, l.x + i * 15, l.y);
  await sleep(300);
  const q = await readPose(page);
  return { ok: dyaw(q, p) > 0.02, y: dyaw(q, p) };
}

/* SwiftShader 特有（2026-11-29 · polish5 沙箱首跑）：设备描述的 DPR 3 / 2.625 让画布达 ~300 万像素，软渲染下单帧 >10s，
   iPhone 13 段 ① 的"按住摇杆能走"在 20 分钟作业里都没轮询完。⇒ **只在软渲染下**把 deviceScaleFactor 压到 1
   （CSS 视口、触控、UA、hasTouch 全不变；生命周期判据与像素无关）。真 GPU 仍用原设备描述。
   GARDEN_ML_DEVICES=iPhone 13 可只跑一台（沙箱 ≤20 分钟作业用；缺省两台）。 */
const SOFT = process.env.GARDEN_SOFT === '1' || /^(swiftshader|soft)$/i.test(process.env.GARDEN_GL || '');
const DEVICES = process.env.GARDEN_ML_DEVICES ? process.env.GARDEN_ML_DEVICES.split(',').map(s => s.trim()) : ['iPhone 13', 'Pixel 7'];

(async () => {
  const t0 = Date.now();
  const port = await listenEphemeral(server);
  const pw = loadPlaywright();
  const browser = await launchChromium(pw.chromium);
  const base = `http://127.0.0.1:${port}/index.html?tier=low&intro=0&debug=1`;
  console.log(`\n[mobile-lifecycle-guard] ${base}`);

  for (const name of DEVICES){
    console.log(`\n── ${name} ──`);
    const { defaultBrowserType, ...desc } = pw.devices[name];   // eslint-disable-line no-unused-vars
    const ctx = await browser.newContext({ ...desc, ...(SOFT ? { deviceScaleFactor: 1 } : {}) });
    const page = await ctx.newPage();
    const errs = [];
    page.on('pageerror', (e) => errs.push(String(e && e.message || e)));
    await page.goto(base, { waitUntil: 'commit', timeout: scaleMs(240000) });
    await page.waitForFunction(() => !!window.__garden, null, { timeout: scaleMs(600000), polling: 500 });
    await page.evaluate(async () => { const a = await import('/src/08-assemble.js'); await a.bootDonePromise; });
    /* 记下所有触摸指针 id（CDP 触摸的 pointerId 由浏览器分配，⑥ 要按 id 释放捕获） */
    await page.evaluate(() => {
      window.__lcIds = new Set(); window.__lcLostIds = new Set();
      addEventListener('pointerdown', (e) => window.__lcIds.add(e.pointerId), true);
      addEventListener('lostpointercapture', (e) => window.__lcLostIds.add(e.pointerId), true);
    });
    const cdp = await ctx.newCDPSession(page);
    const t = new Touch(cdp);
    const vp0 = desc.viewport;

    const pre = await page.evaluate(() => matchMedia('(hover: none)').matches || 'ontouchstart' in window);
    check(`${name}：前提——触控口径（TOUCH_UI）`, pre);
    await freshWalk(page);
    check(`${name}：前提——进入步行`, (await readPose(page)).active);

    /* ① 摇杆中途 pointercancel */
    let m = await pushJoy(page, t, 1);
    check(`${name} ①：按住摇杆能走`, m.ok);
    await t.cancel();
    let s = await stillFor(page);
    check(`${name} ①：touchCancel 后不残留位移/转向`, s.ok, fmt(s));
    m = await pushJoy(page, t, 7); await t.up(7);
    check(`${name} ①：cancel 后新手指能再走`, m.ok);

    /* ② 切后台再回来（无头下切标签不改 visibility，按真机事件序列合成） */
    // 每组回到同一空地；生命周期事件之后先取证，再清理手指，不掩盖残留输入。
    await t.cancel(); await freshWalk(page);
    m = await pushJoy(page, t, 1);
    const simAtHidden = await page.evaluate(() => {
      Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });
      Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' });
      document.dispatchEvent(new Event('visibilitychange'));
      dispatchEvent(new PageTransitionEvent('pagehide', { persisted: true }));
      return window.__garden.simClock();
    });
    /* 先量"只靠切后台事件"是否已释放（此时 CDP 手指仍按着、没有任何 cancel / up），再补 cancel 清 CDP 侧状态 */
    s = await stillFor(page);
    const simAfterHidden = await page.evaluate(() => window.__garden.simClock());
    check(`${name} ②：切后台后仿真钟冻结`, Math.abs(simAfterHidden - simAtHidden) < 1e-6,
      `simTime ${simAtHidden.toFixed(3)} → ${simAfterHidden.toFixed(3)}`);
    check(`${name} ②：切后台（hidden + pagehide）即释放，不残留位移/转向`, s.ok, fmt(s));
    await t.cancel();
    await page.evaluate(() => {
      delete document.hidden; delete document.visibilityState;
      dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true }));
      document.dispatchEvent(new Event('visibilitychange'));
    });
    s = await stillFor(page);
    check(`${name} ②：回到前台后仍静止`, s.ok, fmt(s));
    await t.cancel(); await freshWalk(page);
    m = await pushJoy(page, t, 8); await t.up(8);
    check(`${name} ②：回来后能走`, m.ok, moveFmt(m));
    let l = await lookDrag(page, t, 9); await t.up(9);
    check(`${name} ②：回来后能转头`, l.ok, `Δyaw=${l.y.toFixed(3)}`);

    /* ④ 地址栏收放（只改高度）：摇杆不被打断 */
    await t.cancel(); await freshWalk(page);
    m = await pushJoy(page, t, 1);
    const beforeResize = await readPose(page);
    await page.setViewportSize({ width: vp0.width, height: vp0.height - 56 });
    const pA = await readPose(page);
    const m2 = await waitMoved(page, pA, { minDist: 0.15 });
    check(`${name} ④：地址栏收放（高度 −56px）不打断摇杆`, m2.ok,
      `Δ=${dist(m2.p, pA).toFixed(3)} ` + JSON.stringify({ beforeResize, afterResize: pA, afterWait: m2.p }));
    await t.up(1);
    await page.setViewportSize(vp0);
    s = await stillFor(page);
    check(`${name} ④：抬起后不残留`, s.ok, fmt(s));

    /* ③ 横竖屏旋转（按住摇杆时旋转） */
    await t.cancel(); await freshWalk(page);
    m = await pushJoy(page, t, 1);
    await page.setViewportSize({ width: vp0.height, height: vp0.width });
    await page.evaluate(() => dispatchEvent(new Event('orientationchange')));
    /* 真机旋转时并不保证给仍按着的手指发 cancel —— 这里同样先量"手指仍按着"时是否已释放，再补 cancel */
    s = await stillFor(page);
    check(`${name} ③：旋转后（手指仍按着）不残留位移/转向`, s.ok, fmt(s));
    await t.cancel(); await freshWalk(page);
    m = await pushJoy(page, t, 10); await t.up(10);
    check(`${name} ③：横屏下能走`, m.ok, moveFmt(m));
    l = await lookDrag(page, t, 11); await t.up(11);
    check(`${name} ③：横屏下能转头`, l.ok, `Δyaw=${l.y.toFixed(3)}`);
    let p = await readPose(page);
    check(`${name} ③：横屏无横向溢出`, p.overflow <= 1, `overflow=${p.overflow}`);
    await page.setViewportSize(vp0);
    await page.evaluate(() => dispatchEvent(new Event('orientationchange')));
    await sleep(500);
    p = await readPose(page);
    check(`${name} ③：转回竖屏无横向溢出`, p.overflow <= 1, `overflow=${p.overflow}`);

    /* ⑤ 双指 + 第三指 */
    await t.cancel(); await freshWalk(page);
    m = await pushJoy(page, t, 1);
    l = await lookDrag(page, t, 2);
    check(`${name} ⑤：左走右看同时生效`, m.ok && l.ok, `${moveFmt(m)} Δyaw=${l.y.toFixed(3)}`);
    const before3 = await readPose(page);
    await t.down(3, Math.round(vp0.width * 0.6), Math.round(vp0.height * 0.3));
    await t.move(3, Math.round(vp0.width * 0.6) + 60, Math.round(vp0.height * 0.3) + 60);
    await sleep(300);
    const after3 = await readPose(page);
    check(`${name} ⑤：第三指不扰动转向`, dyaw(after3, before3) < 0.002, `Δyaw=${dyaw(after3, before3).toFixed(4)}`);
    await t.up(3); await t.up(2); await t.up(1);
    s = await stillFor(page);
    check(`${name} ⑤：全部抬起后不残留`, s.ok, fmt(s));

    /* ⑥ 捕获丢失 */
    await t.cancel(); await freshWalk(page);
    m = await pushJoy(page, t, 1);
    const released = await page.evaluate(async () => {
      const { renderer } = await import('/src/02-scene.js');
      const c = renderer.domElement, ids = [];
      window.__lcLostIds.clear();
      for (const id of window.__lcIds || []) if (c.hasPointerCapture(id)){ c.releasePointerCapture(id); ids.push(id); }
      return ids;
    });
    check(`${name} ⑥：前提——摇杆手指持有捕获`, released.length > 0, `released=${released.length}`);
    // Chromium 实测 releasePointerCapture 先清 pending target，下次真实指针事件才派发 lostpointercapture。
    // 保持按住并继续移动，先证明确实收到目标事件，再量残留；不以 touchEnd/cancel 或合成事件代替。
    const held = t.pts.get(1);
    await t.move(1, held.x, held.y - 20);
    const lost = await page.waitForFunction(ids => ids.length > 0 && ids.every(id => window.__lcLostIds.has(id)), released,
      { timeout: scaleMs(60000) }).then(() => true, () => false);
    check(`${name} ⑥：前提——已收到真实捕获丢失事件`, lost);
    s = await stillFor(page);
    check(`${name} ⑥：捕获丢失后不残留位移`, s.ok, fmt(s));
    await t.up(1);
    m = await pushJoy(page, t, 12); await t.up(12);
    check(`${name} ⑥：之后能继续走`, m.ok);

    p = await readPose(page);
    check(`${name}：收尾无横向溢出`, p.overflow <= 1, `overflow=${p.overflow}`);
    check(`${name}：无 pageerror`, errs.length === 0, errs.slice(0, 3).join(' | '));
    await ctx.close();
  }

  await browser.close();
  server.close();   // 不关则事件循环不退，verify-all 会等到硬超时
  const failed = results.filter((r) => !r.ok);
  console.log('\n[mobile-lifecycle-guard] ' + (failed.length ? 'FAIL' : 'ALL PASS')
    + '（' + results.length + ' 项，' + ((Date.now() - t0) / 1000).toFixed(1) + 's）');
  if (failed.length){ console.log('失败项：'); failed.forEach((f) => console.log('  · ' + f.name + (f.detail ? ' — ' + f.detail : ''))); }
  process.exit(failed.length ? 1 : 0);
})().catch((e) => { console.error('[mobile-lifecycle-guard] 崩溃:', e); server.close(); process.exit(2); });
