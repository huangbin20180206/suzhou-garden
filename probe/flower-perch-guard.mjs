// 花圃花头贴枝守卫（纯 node 不需要浏览器？——需要，见下）
//
// ── 为什么要有这一道 ──────────────────────────────────────────────────────
// 2026-12-12 老黄圈图：冬季花圃那株蜡梅，**花片悬在枝丛外的空中**。
// 根因是两套随机流互不知情：花头按"绕整圈 + 随机 lean"独立撒一个圆锥面，
// 而枝是固定 9 根、朝均等 9 个方向。实测 60 团花里 **26 团离最近的枝 >0.5m、最远 0.95m**；
// 冬季叶落尽（gardenWintersweetLeaf=0）后，这些花只剩"悬空"一种读法。
//
// 同类家族（本项目已踩过三次，都是"主体按季节藏了、附件没跟着藏"或"附件与主体两套随机"）：
//   · 20c674c 蜻蜓停在隐形花上（锚点不随季节增删）
//   · 莲蓬杆被 lilyShow 藏了、莲蓬头没藏
//   · e1bf22b 空花头网格（perHead 0 的 instanceMatrix 让门禁读到 undefined）
// ⚠️ 注意 e1bf22b 修的是**另一个**问题，与"悬空花"无关 —— 别以为这次是回退。
//
// ── 判据 ────────────────────────────────────────────────────────────────
//   H1 每团花离最近枝条的距离 ≤ HEAD_MAX（默认 0.12m ≈ 一个花头的半径 + 花梗）
//   H2 离枝最远的那一团也在 HEAD_MAX 内（判"整体"，不是"平均"——26/60 悬空时平均值也不高）
//   H3 自检：把花头按旧算法（独立圆锥面）重算，H1 必须报红
//
// ⚠️ 必须起浏览器：要读实例矩阵。但它只读状态、不依赖像素 ⇒ 归 logic。
// 用法: node probe/flower-perch-guard.mjs
import { launchChromium, listenEphemeral, makeStaticServer, scaleMs } from './_harness.mjs';
import path from 'node:path';
import { execSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
function loadPlaywright(){
  const r = createRequire(import.meta.url);
  try { return r('playwright'); } catch {}
  return r(path.join(execSync('npm root -g', { encoding: 'utf8' }).trim(), 'playwright'));
}
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript',
               '.mjs': 'text/javascript', '.glb': 'model/gltf-binary' };
const server = makeStaticServer(ROOT, MIME, { mimeMode: 'exact', notFoundBody: 'notfound' });

/* 花头中心到最近枝条中线的允许距离（米）。
   0.12 = 花头自身半径(hr 0.030 × 缩放) + 花梗/抖动(0.06) + 一点余量。
   ⚠️ 这不是审美阈值，是**几何判据**：超过它，花就明显不挨着枝。 */
export const HEAD_MAX = 0.12;

const results = [];
const check = (name, ok, detail = '') => {
  results.push({ name, ok: !!ok });
  console.log(`  ${ok ? '✓' : '✗'} ${name}${detail ? ' — ' + detail : ''}`);
};

/* 页内：量每团花到最近枝线段的距离。骨架用 mulberry32(41) 复算（与 twigGeo 同源）。 */
function measureInPage(){
  const g = window.__garden, T = g.THREE;
  const M = new T.Matrix4(), P = new T.Vector3(), Q = new T.Quaternion(), S = new T.Vector3();
  let heads = [], base = null, scale = null, twigCount = 0;
  g.scene.traverse(o => {
    if (o.name === 'fg_wintersweet_head' && o.visible){
      for (let i = 0; i < o.count; i++){ o.getMatrixAt(i, M); P.setFromMatrixPosition(M); heads.push([P.x, P.y, P.z]); }
    }
    if (o.name === 'fg_wintersweet_twig' && o.visible){
      twigCount = o.count;
      o.getMatrixAt(0, M); M.decompose(P, Q, S); base = [P.x, P.y, P.z]; scale = [S.x, S.y, S.z];
    }
  });
  if (!base || !heads.length) return { ok: false, why: '没找到蜡梅花 / 枝（季节不对？）', heads: heads.length, twigCount };

  function mb(a){ return function(){ a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
  const pr = mb(41), br = [];
  for (let i = 0; i < 9; i++){ const a = i / 9 * Math.PI * 2 + pr() * 0.5, lean = 0.30 + pr() * 0.35, L = 0.8 + pr() * 0.25; br.push({ a, lean, L }); }
  const k = scale[1];
  const segs = br.map(b => {
    const sl = Math.sin(b.lean), cl = Math.cos(b.lean);
    return { A: base.slice(), B: [base[0] + Math.cos(b.a) * sl * b.L * k, base[1] + cl * b.L * k, base[2] - Math.sin(b.a) * sl * b.L * k] };
  });
  const d2seg = (p, a, b) => {
    const ab = [b[0]-a[0], b[1]-a[1], b[2]-a[2]], ap = [p[0]-a[0], p[1]-a[1], p[2]-a[2]];
    let t = (ap[0]*ab[0]+ap[1]*ab[1]+ap[2]*ab[2]) / ((ab[0]**2+ab[1]**2+ab[2]**2) || 1);
    t = Math.max(0, Math.min(1, t));
    return Math.hypot(p[0]-(a[0]+ab[0]*t), p[1]-(a[1]+ab[1]*t), p[2]-(a[2]+ab[2]*t));
  };
  const ds = heads.map(h => Math.min(...segs.map(s => d2seg(h, s.A, s.B))));
  ds.sort((a, b) => a - b);
  return { ok: true, n: ds.length, twigCount, med: ds[Math.floor(ds.length/2)], max: ds[ds.length-1],
           over: ds.filter(d => d > 0).length };
}

/* 蜀葵：花串挂在那根直茎上（2026-12-12 同批复核补）。
   ⚠️ 量具要点：茎是**细长圆柱**，CylinderGeometry(h=1) 的 boundingSphere.radius = 0.5 ——
   拿"包围球半径 × 缩放"当支撑半径会得到 0.875m 的假球，把真实距离全掩盖掉
   （第一版量具就这么写错，误报 over05=10）。必须按**线段**量：base → base + (0, scaleY, 0)。 */
function measureHollyhockInPage(){
  const g = window.__garden, T = g.THREE;
  const M = new T.Matrix4(), P = new T.Vector3(), Q = new T.Quaternion(), S = new T.Vector3();
  let tw = null, hd = null;
  g.scene.traverse(o => {
    if (o.name === 'fg_hollyhock_twig' && o.visible) tw = o;
    if (o.name === 'fg_hollyhock_head' && o.visible) hd = o;
  });
  if (!tw || !hd || !hd.count) return { ok: false, why: '当前季节没有蜀葵花（夏季才有）' };
  const segs = [];
  for (let i = 0; i < tw.count; i++){ tw.getMatrixAt(i, M); M.decompose(P, Q, S); if (S.y > 1e-3) segs.push({ A: [P.x, P.y, P.z], B: [P.x, P.y + S.y, P.z] }); }
  if (!segs.length) return { ok: false, why: '蜀葵没有茎（缺陷态：花会悬空）' };
  const heads = [];
  for (let i = 0; i < hd.count; i++){ hd.getMatrixAt(i, M); P.setFromMatrixPosition(M); heads.push([P.x, P.y, P.z]); }
  const d2seg = (p, a, b) => {
    const ab = [b[0]-a[0], b[1]-a[1], b[2]-a[2]], ap = [p[0]-a[0], p[1]-a[1], p[2]-a[2]];
    let t = (ap[0]*ab[0]+ap[1]*ab[1]+ap[2]*ab[2]) / ((ab[0]**2+ab[1]**2+ab[2]**2) || 1);
    t = Math.max(0, Math.min(1, t));
    return Math.hypot(p[0]-(a[0]+ab[0]*t), p[1]-(a[1]+ab[1]*t), p[2]-(a[2]+ab[2]*t));
  };
  const ds = heads.map(h => Math.min(...segs.map(s => d2seg(h, s.A, s.B)))).sort((a, b) => a - b);
  return { ok: true, n: ds.length, stalks: segs.length, med: ds[Math.floor(ds.length / 2)], max: ds[ds.length - 1] };
}

/* 旧算法（缺陷态）复算：证明判据抓得住 */
function measureLegacyInPage(){
  const g = window.__garden, T = g.THREE;
  const M = new T.Matrix4(), P = new T.Vector3(), Q = new T.Quaternion(), S = new T.Vector3();
  let base = null, scale = null, h = 1.7;
  g.scene.traverse(o => { if (o.name === 'fg_wintersweet_twig' && o.visible){ o.getMatrixAt(0, M); M.decompose(P, Q, S); base = [P.x, P.y, P.z]; scale = [S.x, S.y, S.z]; } });
  if (!base) return { ok: false };
  function mb(a){ return function(){ a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
  const pr = mb(41), br = [];
  for (let i = 0; i < 9; i++){ const a = i / 9 * Math.PI * 2 + pr() * 0.5, lean = 0.30 + pr() * 0.35, L = 0.8 + pr() * 0.25; br.push({ a, lean, L }); }
  const k = scale[1];
  const segs = br.map(b => {
    const sl = Math.sin(b.lean), cl = Math.cos(b.lean);
    return { A: base.slice(), B: [base[0] + Math.cos(b.a) * sl * b.L * k, base[1] + cl * b.L * k, base[2] - Math.sin(b.a) * sl * b.L * k] };
  });
  const d2seg = (p, a, b) => {
    const ab = [b[0]-a[0], b[1]-a[1], b[2]-a[2]], ap = [p[0]-a[0], p[1]-a[1], p[2]-a[2]];
    let t = (ap[0]*ab[0]+ap[1]*ab[1]+ap[2]*ab[2]) / ((ab[0]**2+ab[1]**2+ab[2]**2) || 1);
    t = Math.max(0, Math.min(1, t));
    return Math.hypot(p[0]-(a[0]+ab[0]*t), p[1]-(a[1]+ab[1]*t), p[2]-(a[2]+ab[2]*t));
  };
  // 旧算法：随机整圈撒一个圆锥面
  const pr2 = mb(777);
  let worst = 0, over = 0;
  for (let i = 0; i < 60; i++){
    const a = pr2() * Math.PI * 2, t = 0.3 + pr2() * 0.7, lean = 0.3 + pr2() * 0.4;
    const p = [base[0] + Math.cos(a) * Math.sin(lean) * t * h * 0.9, base[1] + Math.cos(lean) * t * h * 0.95, base[2] + Math.sin(a) * Math.sin(lean) * t * h * 0.9];
    const d = Math.min(...segs.map(s => d2seg(p, s.A, s.B)));
    worst = Math.max(worst, d); if (d > 0.12) over++;
  }
  return { ok: true, worst, over };
}

(async () => {
  const port = await listenEphemeral(server);
  const { chromium } = loadPlaywright();
  const browser = await launchChromium(chromium);
  try {
    const page = await browser.newPage({ viewport: { width: 800, height: 600 } });
    page.setDefaultTimeout(scaleMs(240000));
    const errs = [];
    page.on('pageerror', e => errs.push(String(e)));
    await page.goto(`http://127.0.0.1:${port}/index.html?intro=0&tier=low`, { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => window.__garden && document.getElementById('loading')
      && document.getElementById('loading').classList.contains('done'), null, { timeout: scaleMs(240000) });
    await page.evaluate(async () => {
      const g = window.__garden;
      await Promise.race([g.bootDonePromise, new Promise((_, j) => setTimeout(() => j(new Error('bootDone 120s')), 120000))]);
      g.setEnv('season', 'winter');                       // 冬季才是"光枝 + 花"的组合，缺陷在此才显形
      const el = document.getElementById('hourSlider');
      if (el){ el.value = '12'; el.dispatchEvent(new Event('input')); }
      await new Promise(r => setTimeout(r, 1200));
    });

    const m = await page.evaluate(measureInPage);
    check('H0 冬季能读到蜡梅花与枝', m.ok === true, m.ok ? `花 ${m.n} 团 / 枝 ${m.twigCount} 根` : String(m.why));
    check('H1 每团花都贴枝（离最近枝 ≤ ' + HEAD_MAX + 'm）',
      m.ok && m.max <= HEAD_MAX, m.ok ? `中位 ${m.med.toFixed(3)}m / 最远 ${m.max.toFixed(3)}m` : '跳过');
    check('H2 最远的那一团也在阈值内（判整体，不判平均）',
      m.ok && m.max <= HEAD_MAX, m.ok ? `最远 ${m.max.toFixed(3)}m ≤ ${HEAD_MAX}` : '跳过');

    const legacy = await page.evaluate(measureLegacyInPage);
    check('H3 自检：旧算法（独立圆锥面）必须被判红',
      legacy.ok && legacy.worst > HEAD_MAX,
      legacy.ok ? `旧算法最远 ${legacy.worst.toFixed(2)}m / 超阈 ${legacy.over}/60 团` : '跳过');

    /* ── 蜀葵：花串必须挂在那根直茎上（夏季才有花） ── */
    await page.evaluate(async () => {
      const g = window.__garden;
      g.setEnv('season', 'summer');
      const el = document.getElementById('hourSlider');
      if (el){ el.value = '12'; el.dispatchEvent(new Event('input')); }
      await new Promise(r => setTimeout(r, 1200));
    });
    const hol = await page.evaluate(measureHollyhockInPage);
    check('H4 夏季能读到蜀葵花与茎', hol.ok === true, hol.ok ? `花 ${hol.n} 朵 / 茎 ${hol.stalks} 根` : String(hol.why));
    check('H5 蜀葵花贴着茎（离茎线段 ≤ ' + HEAD_MAX + 'm）',
      hol.ok && hol.max <= HEAD_MAX, hol.ok ? `中位 ${hol.med.toFixed(3)}m / 最远 ${hol.max.toFixed(3)}m` : '跳过');

    check('零 pageerror', errs.length === 0, errs.slice(0, 2).join(' | '));
    await page.close();
  } finally {
    await browser.close();
  }

  const failed = results.filter(r => !r.ok).length;
  console.log(`\n[flower-perch-guard] ${failed ? failed + ' FAILED' : 'ALL PASS'}（${results.length} 项）`);
  process.exit(failed ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
