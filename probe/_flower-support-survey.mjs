// 花圃「花果离支撑物」普查（纯诊断，不进 verify-all；探针见 flower-perch-guard）
//
// ── 用途 ──────────────────────────────────────────────────────────────────
// 2026-12-12 两次实地缺陷（冬季蜡梅花悬空、夏季蜀葵花串悬空）都是同一个形状：
//   **花/果的位置与它该长在上面的叶或枝，用的是两套互不知情的随机流。**
// 这一支把"四个季节 × 所有品种"一次扫完，报告每一朵花离最近的支撑有多远。
// 发现可疑项时，把它固化进门禁（flower-perch-guard），而不是每次人眼撞见。
//
// ── 量具（这次踩过坑，写死在这里）────────────────────────────────────────
// ⚠️ 不能用 boundingSphere.radius × 缩放当支撑半径：
//   CylinderGeometry(h=1) 的 boundingSphere 半径是 **0.5**（按高度取球），
//   一个 0.01m 粗的茎会被算成 0.875m 的球 ⇒ 真实悬空全被掩盖（实测算错过一次）。
// ⇒ 一律按**线段**量：茎 base → base+(0,scaleY,0)；分叉枝按骨架逐枝量。
//
// 用法: node probe/_flower-support-survey.mjs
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

const SEASONS = ['spring', 'summer', 'autumn', 'winter'];

function surveyInPage(){
  const g = window.__garden, T = g.THREE;
  const M = new T.Matrix4(), P = new T.Vector3(), Q = new T.Quaternion(), S = new T.Vector3();

  /* 每个实例 → 一条线段（细长物）或一个球（叶团）。叶团用包围球是合理的：
     它的形状本来就近似球；细长的茎/枝必须用线段。 */
  const data = {};
  g.scene.traverse(o => {
    if (!o.isInstancedMesh || !/^fg_/.test(o.name || '')) return;
    const m = /^fg_([a-z]+)_(leaf|head|twig)$/.exec(o.name);
    if (!m) return;
    if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere();
    const bs = o.geometry.boundingSphere.radius;
    const isTwig = m[2] === 'twig';
    const arr = [];
    for (let i = 0; i < o.count; i++){
      o.getMatrixAt(i, M); M.decompose(P, Q, S);
      if (isTwig){
        /* 茎/枝：按竖直线段量（twigGeo 的分叉枝近似为"从根部到最高点"的轴，
           够用于普查；要精确定位请用 flower-perch-guard 的骨架法）。 */
        arr.push({ kind: 'seg', A: [P.x, P.y, P.z], B: [P.x, P.y + bs * S.y * 2, P.z] });
      } else {
        arr.push({ kind: 'ball', c: [P.x, P.y, P.z], r: bs * Math.max(S.x, S.y, S.z) });
      }
    }
    (data[m[1]] = data[m[1]] || {})[m[2]] = { vis: o.visible, count: o.count, items: arr };
  });

  const d2seg = (p, a, b) => {
    const ab = [b[0]-a[0], b[1]-a[1], b[2]-a[2]], ap = [p[0]-a[0], p[1]-a[1], p[2]-a[2]];
    let t = (ap[0]*ab[0]+ap[1]*ab[1]+ap[2]*ab[2]) / ((ab[0]**2+ab[1]**2+ab[2]**2) || 1);
    t = Math.max(0, Math.min(1, t));
    return Math.hypot(p[0]-(a[0]+ab[0]*t), p[1]-(a[1]+ab[1]*t), p[2]-(a[2]+ab[2]*t));
  };
  const dist = (p, s) => s.kind === 'seg'
    ? d2seg(p, s.A, s.B)
    : Math.max(0, Math.hypot(p[0]-s.c[0], p[1]-s.c[1], p[2]-s.c[2]) - s.r);

  const out = [];
  for (const [sp, d] of Object.entries(data)){
    if (!d.head || !d.head.vis || !d.head.count) continue;
    const sup = [];
    if (d.leaf && d.leaf.vis && d.leaf.count) sup.push(...d.leaf.items);
    if (d.twig && d.twig.vis && d.twig.count) sup.push(...d.twig.items);
    if (!sup.length){ out.push({ sp, heads: d.head.count, note: '无可见叶/枝支撑' }); continue; }
    const ds = d.head.items.map(h => Math.min(...sup.map(s => dist(h.kind === 'ball' ? h.c : h.A, s)))).sort((a, b) => a - b);
    out.push({ sp, heads: d.head.count,
      med: +ds[Math.floor(ds.length / 2)].toFixed(3), max: +ds[ds.length - 1].toFixed(3),
      over05: ds.filter(v => v > 0.5).length });
  }
  return out;
}

(async () => {
  const port = await listenEphemeral(server);
  const { chromium } = loadPlaywright();
  const browser = await launchChromium(chromium);
  try {
    const page = await browser.newPage({ viewport: { width: 800, height: 600 } });
    page.setDefaultTimeout(scaleMs(240000));
    await page.goto(`http://127.0.0.1:${port}/index.html?intro=0&tier=low`, { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => window.__garden && document.getElementById('loading')
      && document.getElementById('loading').classList.contains('done'), null, { timeout: scaleMs(240000) });
    await page.evaluate(async () => {
      await Promise.race([window.__garden.bootDonePromise,
        new Promise((_, j) => setTimeout(() => j(new Error('bootDone 120s')), 120000))]);
    });

    let bad = 0;
    for (const season of SEASONS){
      const rows = await page.evaluate(async (s) => {
        const g = window.__garden;
        g.setEnv('season', s);
        const el = document.getElementById('hourSlider');
        if (el){ el.value = '12'; el.dispatchEvent(new Event('input')); }
        await new Promise(r => setTimeout(r, 1200));
        return null;   // 真正的测量在下面单独 evaluate
      }, season);
      const res = await page.evaluate(surveyInPage);
      console.log(`\n── ${season} ──`);
      for (const r of res){
        const flag = r.note ? ' ⚠' : (r.over05 > 0 ? ' ⚠' : '');
        if (flag) bad++;
        console.log(`  ${(r.sp + '            ').slice(0, 14)} 花 ${String(r.heads).padStart(3)}` +
          (r.note ? `  ${r.note}` : `  离支撑 中位 ${r.med}m / 最远 ${r.max}m / 超0.5m ${r.over05} 朵`) + flag);
      }
    }
    console.log(`\n[_flower-support-survey] ${bad ? bad + ' 项可疑（该季节×品种组合）' : '全部通过'}`);
    await browser.close();
    process.exit(bad ? 1 : 0);
  } catch (e) {
    await browser.close().catch(() => {});
    console.error(e); process.exit(1);
  }
})();
