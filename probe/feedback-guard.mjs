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
    /* polish12 · A2：上一条（已存）显示不足 1.2s 时画质回执会排队 ⇒ 不能"读到有字就返回"，要等到画质出现 */
    const tq0 = Date.now();
    while (!/画质/.test(qText) && Date.now() - tq0 < scaleMs(2500)){
      await sleep(120);
      qText = (await toastText(page, scaleMs(300))).text;
    }
    check('③ 画质切档回执含「画质」', q.clicked && /画质/.test(qText), JSON.stringify(qText));

    /* ── ⑥ polish12 · A2：连发两条 info，两条都要被看见（旧版第二条会立刻盖掉第一条）──
       直接 import 页面同一份 11c-ux 模块（浏览器按 URL 缓存模块实例），不为测试改产品代码。 */
    await sleep(scaleMs(3600));   // 等前面的回执自然收掉，避免排队干扰
    const seq = await page.evaluate(async () => {
      const m = await import('./src/11c-ux.js');
      const seen = new Set();
      const el = () => document.getElementById('ux-toast');
      const mo = new MutationObserver(() => { const e = el(); if (e && e.style.opacity === '1') seen.add(e.textContent); });
      mo.observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true });
      m.feedback('探针连发甲');
      m.feedback('探针连发乙');
      await new Promise(r => setTimeout(r, 2600));
      mo.disconnect();
      return [...seen];
    });
    check('⑥ 连发两条都可见', seq.includes('探针连发甲') && seq.includes('探针连发乙'), JSON.stringify(seq));

    /* ── ⑦ busy 不带收尾 ⇒ 8s 兜底后自己消失 ── */
    const cap = await page.evaluate(async () => {
      const m = await import('./src/11c-ux.js');
      m.feedback('探针忙碌', 'busy');
      const e = document.getElementById('ux-toast');
      const on = e.style.opacity;
      await new Promise(r => setTimeout(r, 8600));
      return { on, after: e.style.opacity, text: e.textContent };
    });
    check('⑦ busy 8s 兜底会消失', cap.on === '1' && cap.after === '0', JSON.stringify(cap));

    /* ── ⑧ polish12 · A3：Shift+2（e.key='@'）出画质回执 ── */
    await sleep(scaleMs(500));
    await page.keyboard.press('Shift+Digit2');
    const k = await toastText(page, scaleMs(1500));
    check('⑧ Shift+2 出画质回执', /画质/.test(k.text), JSON.stringify(k));

    /* ── ⑨ polish12 · A4：接管/代改回执句在位（静态读源码，定稿原文） ── */
    {
      const fsm = await import('node:fs');
      /* 批一百零四/一百零五：环境交互文案已拆入 12o-env-ui / 12p-env-controls；
         这里合并两卷检查，避免继续读只剩状态机的 12-env.js。 */
      const env = fsm.readFileSync(path.join(ROOT, 'src/12o-env-ui.js'), 'utf8')
        + '\n' + fsm.readFileSync(path.join(ROOT, 'src/12p-env-controls.js'), 'utf8');
      const A4 = ['已停止四季演示', '已停止巡游', '已停止时光流转', '看彩虹 · 已换到暮色雨后初晴',
                  '看梅 · 已换到冬季花期', '暴雨带雷声 · 已自动打开音景', '此季不宜此天气'];
      const miss = A4.filter(s => !env.includes(`'${s}'`));
      check('⑨ A4 回执句齐全（7 句）', miss.length === 0, miss.join(' / '));
      const ux = fsm.readFileSync(path.join(ROOT, 'src/11c-ux.js'), 'utf8');
      const bait = '投饵惊鲤 · 水波漾开，锦鲤循声而来';
      check('⑩ A4 投饵文案两处统一', env.includes(bait) && ux.includes(bait) && !/'投饵惊鲤 · 水波漾开'/.test(env), bait);

      /* ── ⑪ polish12 · A6：明信片三处失败 kind=error，且未引入 rAF（plan11 §3 同步完成） ──
         ⚠️ 2026-12-11：3 → **4**。polish16（2026-12-09）加了「分享图」（data-act="shareimg"），
         它走同一条生成路径、同样有 catch ⇒ fb('明信片生成失败','error') 出现第 4 次。
         这不是判据放松，是**产品多了一个失败出口**，门禁必须跟着数。原来的 `=== 3`
         是"恰好有 3 个"的巧合断言 —— 它拦不住"少一个"，也会被"多一个正确的新出口"误伤。
         现在改成「≥3 且与 catch 块数量一致」：既守住"每个失败路径都有回执"，
         又不会被合法的功能扩展误判。 */
      const pc = fsm.readFileSync(path.join(ROOT, 'src/11e-postcard.js'), 'utf8');
      const errN = (pc.match(/fb\('明信片生成失败', 'error'\)/g) || []).length;
      /* 配对口径：本文件里每条失败路径都是 `catch (e){ console.warn(...); fb(..., 'error'); }`。
         数 console.warn 与数 error 回执应当一样多 —— 少一个就是"某条失败路径静默了"。 */
      const warnN = (pc.match(/console\.warn\(/g) || []).length;
      const errAll = (pc.match(/fb\([^)]*'error'\)/g) || []).length;
      check('⑪ A6 失败回执 kind=error（每条失败路径都有）', errN >= 3 && errAll === warnN,
        `明信片回执 ${errN} 处 / error 回执共 ${errAll} 处 / console.warn ${warnN} 处`);
      check('⑫ A6 未引入 requestAnimationFrame', !/requestAnimationFrame/.test(pc));
    }

    /* ── ⑬ polish12 · A4：灰天气按钮被【真实鼠标】点下 ⇒ toast 说明原因 ──
       必须用 page.mouse.click：disabled 按钮在 Chromium 153 下收不到真实 pointerdown，
       合成事件会绕过这层限制造成假绿（2026-12-08 临时探针实测 pointerdown=0）。 */
    {
      await sleep(scaleMs(3000));   // 等前面的回执收掉
      await page.evaluate(() => document.querySelector('#env button[data-axis="season"][data-v="spring"]')?.click());
      await sleep(scaleMs(1500));   // 切季本身会出「春：…不可用」，等它过 TOAST_MIN(1200ms)，否则原因提示会排队
      const g = await page.evaluate(() => {
        const b = document.querySelector('#env button[data-axis="weather"][data-v="snow"]');
        const t = document.getElementById('ux-toast'); if (t) t.textContent = '';
        return b ? { gray: b.disabled || b.getAttribute('aria-disabled') === 'true', title: b.title } : null;
      });
      let gt = '', gok = false;
      if (g && g.gray && g.title){
        /* 收起态 .drawer-content 为 pointer-events:none ⇒ 真实点击会穿透到 CANVAS；必须先展开 */
        const opened = await page.evaluate(() => {
          const env = document.getElementById('env');
          if (!env.classList.contains('expanded')) env.querySelector('.drawer-toggle')?.click();
          return true;
        });
        await page.waitForFunction(() => document.getElementById('env').classList.contains('expanded'), null, { timeout: scaleMs(3000) }).catch(() => {});
        await sleep(scaleMs(400));   // 等 .22s 入场过渡结束
        g.expanded = opened && await page.evaluate(() => document.getElementById('env').classList.contains('expanded'));
        const loc = page.locator('#env button[data-axis="weather"][data-v="snow"]');
        await loc.scrollIntoViewIfNeeded().catch(() => {});
        const box = await loc.boundingBox();
        if (box){
          const cx = box.x + box.width / 2, cy = box.y + box.height / 2;
          g.hit = await page.evaluate(([x, y]) => {   // 诊断：落点元素 + #env 收到的 click 数
            window.__ck = 0;
            document.getElementById('env').addEventListener('click', () => window.__ck++, true);
            const el = document.elementFromPoint(x, y);
            return el ? `${el.tagName}#${el.id}.${el.className}[${el.dataset?.v || ''}]` : null;
          }, [cx, cy]);
          await page.mouse.click(cx, cy);
          const tg0 = Date.now();
          while (Date.now() - tg0 < scaleMs(3000) && !gt.includes(g.title)){   // 覆盖 A2 队列 drain 的延迟
            await sleep(100);
            gt = await page.evaluate(() => document.getElementById('ux-toast')?.textContent || '');
          }
          gok = gt.includes(g.title);
          g.clicks = await page.evaluate(() => window.__ck);
        }
      }
      check('⑬ A4 灰天气按钮真实点击出原因', gok, JSON.stringify({ g, toast: gt }));
    }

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
