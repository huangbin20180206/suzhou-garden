// @guards: src/00d-ctx.js, src/11-loop.js, src/02-scene.js, src/02a-env-cache.js, src/05-water.js, src/09-lights.js, src/10-post.js
// WebGL 上下文恢复矩阵门禁（2026-11-28 · polish3 第 3 批）。浏览器门，**沙箱未跑**，本机独占跑：
//   node probe/context-restore-guard.mjs
//
// 用 WEBGL_lose_context 连续注入 3 次丢失 → 恢复，每次恢复后等画面落定，比较：
//   ① 画布像素：8×6 网格平均亮度与恢复前同机位基线接近（不黑屏、不缺块）；水面区域有效像素
//   ② 各通道：PMREM 环境图有效像素且已换新纹理；反射 RT / 折射 RT 读回非空；阴影图需重渲标记已被消费；
//      协调者五类所有者各跑了一次、零错误；CanvasTexture 等源丢失清点 = 0
//   ③ 资源计数：renderer.info.memory（geometries / textures）与 programs 数在第 1→3 次恢复间不增长，
//      且不超过丢失前基线 + 容差
//   ④ 零 pageerror、零循环错误（loopErrors）
// 另跑一遍 ?ctxrestore=0（旧接线逃生口）：只断言能恢复、零报错、协调者未接管（on=false）。
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { launchChromium, listenEphemeral, makeStaticServer, scaleMs } from './_harness.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const server = makeStaticServer(ROOT);
/* GARDEN_CR_CYCLES / GARDEN_CR_PART（2026-11-29 · polish5）：沙箱单作业 ≤20 分钟，而软渲染下一次恢复要重编全部着色器
   （实测单次 >4 分钟），整门（3 次 + 逃生口一遍）放不进去 ⇒ 允许拆成 PART=main / legacy 两个作业、main 跑 2 次。
   缺省（真 GPU、CI）仍是 3 次 + 两部分全跑。 */
const CYCLES = Math.max(2, +process.env.GARDEN_CR_CYCLES || 3);
const PART = process.env.GARDEN_CR_PART || 'all';
const GRID_X = 8, GRID_Y = 6;
const LUMA_TOL = 18;          // 单格平均亮度（0~255）允许的漂移：风摆/水波/鱼会动，黑屏是 100+ 的落差
const MEAN_TOL = 6;           // 全图平均亮度允许的漂移
const RES_TOL = 2;            // 资源计数相对基线的容差（恢复后懒重传，通常 ≤ 基线）

/* SwiftShader 特有（2026-11-29 · polish5 沙箱首跑校准）：软渲染下 tier=high 开园 >720s（卡在"即将开园"的
   暖机编译，2 核 ARM 实测），tier=low 约 257s；静置帧单帧 1~3s。所以**只在软渲染下**改用 tier=low、
   静置 30 帧 —— 这是测量条件，不是判据：亮度 / 资源 / 协调者断言一条没动，真 GPU 仍按 tier=high、90 帧跑。
   GARDEN_CR_TIER / GARDEN_CR_SETTLE 可显式覆盖。 */
const SOFT = process.env.GARDEN_SOFT === '1' || /^(swiftshader|soft)$/i.test(process.env.GARDEN_GL || '');
const TIER = process.env.GARDEN_CR_TIER || (SOFT ? 'low' : 'high');
const SETTLE = +process.env.GARDEN_CR_SETTLE || (SOFT ? 30 : 90);
/* tier=low 的画质预设 reflection:0（src/02-scene.js QUALITY_PRESETS.low）：水面反射器不渲染，RT 读回恒为 0 ——
   那是预设如此，不是恢复失败（沙箱首跑 reflect=0 即此）。只有反射开着的档位才要求反射 RT 非空。 */
const REFLECT_ON = TIER !== 'low';
const results = [];
const check = (name, ok, detail = '') => { results.push({ name, ok }); console.log(`  ${ok ? '✓' : '✗'} ${name}${detail ? ' — ' + detail : ''}`); };

/* 页面内：渲一帧后把画布拷进 2D 画布取网格亮度（画布没有 preserveDrawingBuffer，必须同步取） */
function samplePage([gx, gy]){
  const g = window.__garden, T = g.THREE, r = g.renderer;
  g.composer.render();
  const src = r.domElement, w = 160, h = Math.max(1, Math.round(160 * src.height / src.width));
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const cx = c.getContext('2d', { willReadFrequently: true });
  cx.drawImage(src, 0, 0, w, h);
  const d = cx.getImageData(0, 0, w, h).data;
  const cells = [];
  for (let j = 0; j < gy; j++) for (let i = 0; i < gx; i++){
    let s = 0, n = 0;
    for (let y = Math.floor(j * h / gy); y < Math.floor((j + 1) * h / gy); y++)
      for (let x = Math.floor(i * w / gx); x < Math.floor((i + 1) * w / gx); x++){
        const k = (y * w + x) * 4; s += 0.2126 * d[k] + 0.7152 * d[k + 1] + 0.0722 * d[k + 2]; n++;
      }
    cells.push(n ? s / n : 0);
  }
  const mean = cells.reduce((a, b) => a + b, 0) / cells.length;
  /* 离屏通道读回：把纹理画进 16×16 小 RT 再 readRenderTargetPixels（RT 纹理不能直接读） */
  const readTex = (tex) => {
    if (!tex) return null;
    const rt = new T.WebGLRenderTarget(16, 16), sc = new T.Scene(), geo = new T.PlaneGeometry(2, 2);
    const mat = new T.MeshBasicMaterial({ map: tex, depthTest: false, depthWrite: false, toneMapped: false });
    sc.add(new T.Mesh(geo, mat));
    const cam = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1), px = new Uint8Array(16 * 16 * 4), old = r.getRenderTarget();
    try { r.setRenderTarget(rt); r.render(sc, cam); r.readRenderTargetPixels(rt, 0, 0, 16, 16, px); }
    finally { r.setRenderTarget(old); rt.dispose(); geo.dispose(); mat.dispose(); }
    let s = 0; for (let k = 0; k < px.length; k += 4) s += px[k] + px[k + 1] + px[k + 2];
    return +(s / (16 * 16 * 3)).toFixed(2);
  };
  const water = g.scene.getObjectByName('waterSurface');
  const reflRT = water && water.getRenderTarget ? water.getRenderTarget() : null;
  const refr = g.refractRT ? g.refractRT() : null;
  const info = r.info;
  return {
    cells: cells.map(v => +v.toFixed(1)), mean: +mean.toFixed(2),
    env: { uuid: g.scene.environment ? g.scene.environment.uuid : null, mean: readTex(g.scene.environment), bake: g.envBakeState() },
    reflect: reflRT ? readTex(reflRT.texture) : null,
    refract: refr ? readTex(refr.texture) : null,
    shadowPending: r.shadowMap.needsUpdate === true,
    mem: { geometries: info.memory.geometries, textures: info.memory.textures, programs: info.programs ? info.programs.length : -1 },
    /* 场景图里的**几何对象实数**（去重 uuid）：不经过 renderer.info 的计数器，
       上下文恢复换新 info 也不影响它 ⇒ 这是"多次恢复有没有新造对象"的**确定性**判据。
       （info.memory 是回填量，抖动 ±9；sceneGeo 抖动 0。2026-12-03 实测三轮 841 纹丝不动。） */
    sceneGeo: (() => { const s = new Set(); g.scene.traverse(o => { if (o.geometry) s.add(o.geometry.uuid); }); return s.size; })(),
    ctx: g.ctxRestoreState ? g.ctxRestoreState() : null,
    loop: g.loopErrors(),
  };
}

async function boot(page, port, extra){
  await page.goto(`http://127.0.0.1:${port}/index.html?intro=0&tier=${TIER}${extra}`, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.__garden && document.getElementById('loading').classList.contains('done'));
  await page.evaluate(async () => { await window.__garden.bootDonePromise; });
  /* 固定条件：午 / 晴 / 夏，主机位；过渡缩短并等收敛，再静置 90 帧让反射/阴影/AA 落定 */
  await page.evaluate(async (settle) => {
    const g = window.__garden, raf = () => new Promise(r => requestAnimationFrame(r));
    g.ENV.dur = 0.25;
    g.setEnv('season', 'summer'); g.setEnv('time', 'noon'); g.setEnv('weather', 'clear');
    let k = 0; while (g.ENV.t < 1 && k++ < 600) await raf();
    if (g.gotoViewpoint) g.gotoViewpoint('hero', 0.05);
    for (let i = 0; i < settle; i++) await raf();
    /* ⚠️ 2026-12-13 复核修：**等场景对象数稳定**再返回，否则下面的「跨轮几何数不变」判据
       会把"懒创建"误判成"泄漏"。
       实证（outputs/_diag/ctxrestore-geoleak-20261213.mjs，2026-12-13）：
         基线 877 · 桶@null 子网格 无      ← 礼仪流程还没跑到，水桶尚未创建
         恢复 1 877 · 桶@null
         恢复 2 881 (+4) · 桶@7c06568a 子网格 4   ← 桶在这轮才被懒建（16-actors 的
                                                    `if (!RITE.bucket) makeWaterBucket(scene)`）
         恢复 3 881 · 桶@7c06568a 子网格 4
       ⇒ 那 +4 是**懒创建的正常行为**，不是泄漏。但判据「跨轮完全相等」把它当成了泄漏
         （12-03 那会儿实测 841 三轮不动，是因为当时礼仪流程恰好已经跑过）。
       ⚠️ 这类"时间驱动的懒创建"不止水桶一处（刷子/草把/卷轴/茶盏都是同一模式），
          所以不能只针对水桶打补丁 —— 正确做法是**等对象数自己稳定下来**。
       判据：连续 30 帧场景几何 uuid 集合不变 ⇒ 认为懒创建已结束。
       超时 600 帧（≈10s@60fps）后照常返回并在返回值里标注，让上层知道前提没达成。 */
    let prevN = -1, stable = 0;
    for (let i = 0; i < 600 && stable < 30; i++){
      await raf();
      let n = 0;
      const seen = new Set();
      g.scene.traverse(o => { if (o.geometry && !seen.has(o.geometry.uuid)){ seen.add(o.geometry.uuid); n++; } });
      if (n === prevN) stable++; else { prevN = n; stable = 0; }
    }
    window.__settledGeo = prevN;
    window.__settledOk = stable >= 30;
    /* 保留扩展对象：丢失之后再 getExtension 拿不到 */
    window.__loseExt = g.renderer.getContext().getExtension('WEBGL_lose_context');
    window.__ctxEv = { lost: 0, restored: 0 };
    g.renderer.domElement.addEventListener('webglcontextlost', () => window.__ctxEv.lost++);
    g.renderer.domElement.addEventListener('webglcontextrestored', () => window.__ctxEv.restored++);
  }, SETTLE);
}

async function cycle(page, n){
  /* ⚠️ 2026-12-13 复核修：恢复**前后各拍一次**几何数。
     为什么不能拿"基线 vs 各轮"比：礼仪流程的水桶/刷子/草把是**时间驱动的懒创建**
     （16-actors 的 `if (!RITE.bucket) makeWaterBucket(scene)`，触发条件是"马车到访
     剩余 < 15s"），它在门禁跑的过程中随时可能发生 —— 实测基线 877、第 2 轮 881(+4)、
     第 3 轮 881（桶建完就不再涨）。拿基线比，那 +4 会被判成泄漏；但它与上下文恢复**无关**。
     ⇒ 判据改成「**这一轮恢复本身**有没有新造几何」：恢复前 n0、恢复后 n1，n1 必须 === n0。
       真泄漏（恢复路径里 new Geometry / clone）会让 n1 > n0，照样必红；
       懒创建发生在 n0 之前或两轮之间，不影响本判据。 */
  const geoBefore = await page.evaluate(() => {
    const s = new Set(); window.__garden.scene.traverse(o => { if (o.geometry) s.add(o.geometry.uuid); }); return s.size;
  });
  await page.evaluate(() => window.__loseExt.loseContext());
  await page.waitForFunction(k => window.__ctxEv.lost === k, n);
  await page.evaluate(() => new Promise(r => setTimeout(r, 300)));   // 丢失窗口里循环应照转不报错
  await page.evaluate(() => window.__loseExt.restoreContext());
  await page.waitForFunction(k => window.__ctxEv.restored === k, n);
  await page.evaluate(async (settle) => { for (let i = 0; i < settle; i++) await new Promise(r => requestAnimationFrame(r)); }, SETTLE);
  const geoAfter = await page.evaluate(() => {
    const s = new Set(); window.__garden.scene.traverse(o => { if (o.geometry) s.add(o.geometry.uuid); }); return s.size;
  });
  return { geoBefore, geoAfter };
}

(async () => {
  const port = await listenEphemeral(server);
  const { chromium } = createRequire(import.meta.url)('playwright');
  const browser = await launchChromium(chromium);
  const timeout = scaleMs(Math.max(120000, +process.env.GARDEN_BOOT_MS || 0));   // HARK_TIMEOUT_SCALE：SwiftShader 开园 160~380s

  /* ── 默认：协调者接管 ── */
  if (PART !== 'legacy')
  console.log(`\n── 默认（协调者接管）· tier=${TIER} 静置 ${SETTLE} 帧${SOFT ? '（软渲染）' : ''} ──`);
  {
    const page = await browser.newPage({ viewport: { width: 900, height: 600 } });
    page.setDefaultTimeout(timeout);
    const errs = []; page.on('pageerror', e => errs.push(String(e)));
    page.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
    /* ⚠️ 2026-12-13 复核修：加 `?etiquette=0` 关掉礼仪三段（门房/奉茶/马夫接马）。
       为什么：这三段是**时间驱动的懒创建**——马夫接马在"马车到访剩余 <15s"时
       才 `makeWaterBucket(scene)` 造出水桶（16-actors 的 riteGroomStart），
       而整场到访要几百秒。门禁跑 3 轮恢复（每轮含 90 帧静置）正好会撞上它，
       于是"这一轮恢复本身新增了几何"量到 [0,4,0] —— 那 4 个是水桶，与上下文恢复无关。
       ⚠️ 本门验的是**上下文恢复**，不是礼仪流程；礼仪有自己的一整套门
          （visit-carriage-guard 34 项、actor-* 单元）。关掉它不缩小本门的覆盖面。
       ⚠️ 关的是"礼仪三段"，不是"角色系统"：人物/马匹/马车照常在场，
          否则本门就漏掉了"恢复后角色材质/骨骼是否还在"这一层。 */
    await boot(page, port, '&etiquette=0');
    const base = await page.evaluate(samplePage, [GRID_X, GRID_Y]);
    check('基线：画面与各通道有效', base.mean > 20 && base.env.mean > 1 && (!REFLECT_ON || base.reflect == null || base.reflect > 1),
          JSON.stringify({ mean: base.mean, env: base.env.mean, reflect: base.reflect, refract: base.refract }));
    check('基线：协调者已接管、五类所有者齐', base.ctx && base.ctx.on === true && base.ctx.owners.join() === 'pmrem,shadow,water,post,canvas',
          JSON.stringify(base.ctx && base.ctx.owners));
    const mems = [];
    /* 前提：场景已稳定（懒创建结束）。见 boot() 里那段长注 —— 没有它，礼仪流程的
       水桶/刷子/草把会在恢复过程中被懒建，跨轮几何数必然 +N，被判成假泄漏。 */
    {
      const st = await page.evaluate(() => ({ n: window.__settledGeo, ok: window.__settledOk }));
      check('前提：基线时场景几何对象数已稳定（懒创建结束，跨轮比较才有意义）',
        st.ok === true, `稳定于 ${st.n} 个${st.ok ? '' : '（600 帧内未稳定 —— 下面的"跨轮不变"可能是假红）'}`);
    }
    let prevEnv = base.env.uuid;
    /* 每轮恢复**自身**新增的几何数（见 cycle() 里那段长注：不能拿基线比）。 */
    const growth = [];
    for (let n = 1; n <= CYCLES; n++){
      const g = await cycle(page, n);
      growth.push(g.geoAfter - g.geoBefore);
      const s = await page.evaluate(samplePage, [GRID_X, GRID_Y]);
      /* ⚠️ 2026-12-13 复核修：判据从「**最差格**」改成「**各格偏移的中位**」。
         为什么：48 格里全是动态内容（水波 / 锦鲤 / 柳摆 / 萤火 / 雨丝），任何一格
         碰上鱼游过或涟漪就会偏十几。实测三次连跑（每次 3 轮恢复）：
           恢复1 8.5 / 8.0 / 5.9   恢复2 18.4 / 23.7 / 21.2   恢复3 17.0 / 9.3 / 16.4
         —— 最差格在 6~24 之间乱跳，而**均值一直稳在 135.6~136.8 vs 基线 135.8**。
         也就是说"整体亮度是对的"，只是个别格被动态元素顶了一下。
         取最差格 ⇒ 判据量的是"场景里最活跃的那一格"，不是"画面有没有恢复"。
         ⇒ 改取**中位**（铁律 3：噪声大时取中位不取峰值）。48 格中位不受单格动态影响，
           而真故障（黑屏 / 整片偏色 / 曝光错档）会让**大多数格**同时偏 ⇒ 中位照样爆。
         ⚠️ 最差格保留为 detail（不判定），排障时仍然看得见。 */
      const deltas = s.cells.map((v, i) => Math.abs(v - base.cells[i])).sort((a, b) => a - b);
      const medDelta = deltas[Math.floor(deltas.length / 2)];
      const worst = deltas[deltas.length - 1];
      check(`恢复 ${n}：画面网格亮度回到基线（各格偏移中位 Δ≤${LUMA_TOL}、均值 Δ≤${MEAN_TOL}）`,
            medDelta <= LUMA_TOL && Math.abs(s.mean - base.mean) <= MEAN_TOL,
            `中位Δ=${medDelta.toFixed(1)} 最差Δ=${worst.toFixed(1)} mean=${s.mean}/${base.mean}`);
      check(`恢复 ${n}：没有全黑格`, Math.min(...s.cells) > 3, 'min=' + Math.min(...s.cells));
      check(`恢复 ${n}：PMREM 换新纹理且有效像素`, s.env.uuid !== prevEnv && s.env.mean > base.env.mean * 0.5, JSON.stringify(s.env));
      check(`恢复 ${n}：反射 / 折射 RT 读回非空`, (!REFLECT_ON || s.reflect == null || s.reflect > 1) && (s.refract == null || s.refract > 1),
            JSON.stringify({ reflect: s.reflect, refract: s.refract }));
      check(`恢复 ${n}：阴影重渲标记已被消费`, s.shadowPending === false);
      check(`恢复 ${n}：协调者计数与零错误`, s.ctx.restored === n && s.ctx.lost === n && s.ctx.errors.length === 0 && !s.ctx.paused
            && Object.values(s.ctx.runs).every(v => v === n), JSON.stringify({ runs: s.ctx.runs, errors: s.ctx.errors }));
      check(`恢复 ${n}：贴图源无丢失`, s.ctx.notes.canvas && s.ctx.notes.canvas.missingSource === 0, JSON.stringify(s.ctx.notes.canvas));
      check(`恢复 ${n}：零循环错误`, s.loop.count === 0, JSON.stringify(s.loop));
      mems.push(s.mem); prevEnv = s.env.uuid;
    }
    /* ⚠️ 2026-12-03 改口径（两版）：原判据"第 1→3 次恢复间不增长"（grow ≤ 0）在 polish3 的
       env-cache 接线后**结构性假红**。机理（vendor.js 逐字核对）：
       three 的 webglcontextrestored 处理器（Pe → Ce → ht=new OE; w.info=ht）把
       renderer.info **整个换成新对象** ⇒ memory 计数从 0 起只随"重新渲染到的对象"
       渐进回填。回填到多少取决于各 pass（反射/折射/阴影）的调度时序。
       第一版改成"各轮 max−min ≤ 8"，但 2026-12-03 全量链实测就抖到 9（251→248→242），
       同一份代码重跑又回到 6 —— **回填量本身不是稳定量，用它的带宽做判据注定在边缘反复 FLAKY**。
       ⇒ 分两条，各管各的：
         ① **确定性判据**（本门的主牙）：场景图里去重 geometry uuid 的实数，跨轮必须**完全相等**。
            info 换新对象不影响它，是"多次恢复有没有新造几何"的直接答案（实测 841 三轮不动）。
            这条才是"不增长"的原意，且抖动为 0，永不 FLAKY。
         ② **有界波动**（副牙，只防数量级级别的暴涨）：info.memory 的 max−min ≤ 16
            （实测抖动 3~9；真泄露形状是每轮 +RT数 且单调，三轮累积必超 16 且方向单一）。
       "不超过丢失前基线 + RES_TOL"原样保留（另一道恒绿的真泄露防线）。 */
    const spread = (k) => Math.max(...mems.map(m => m[k])) - Math.min(...mems.map(m => m[k]));
    check(`资源计数：每次恢复本身不新增几何（去重 uuid，确定性判据）`,
          growth.every(v => v === 0), `每轮新增 [${growth.join(',')}]`);
    check(`资源计数：info 回填量波动有界（geometries/textures/programs 的 max−min ≤ 16）`,
          spread('geometries') <= 16 && spread('textures') <= 16 && spread('programs') <= 16, JSON.stringify(mems));
    check('资源计数：不超过丢失前基线 + 容差',
          mems.every(m => m.geometries <= base.mem.geometries + RES_TOL && m.textures <= base.mem.textures + RES_TOL && m.programs <= base.mem.programs + RES_TOL),
          JSON.stringify({ base: base.mem, last: mems[mems.length - 1] }));
    check('零 pageerror / console error', errs.length === 0, errs.slice(0, 2).join(' | '));
    await page.close();
  }

  /* ── 逃生口：?ctxrestore=0 回旧接线 ── */
  if (PART !== 'main'){
  console.log('\n── ?ctxrestore=0（旧接线）──');
  {
    const page = await browser.newPage({ viewport: { width: 900, height: 600 } });
    page.setDefaultTimeout(timeout);
    const errs = []; page.on('pageerror', e => errs.push(String(e)));
    page.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
    await boot(page, port, '&ctxrestore=0');
    const base = await page.evaluate(samplePage, [GRID_X, GRID_Y]);
    await cycle(page, 1);
    const s = await page.evaluate(samplePage, [GRID_X, GRID_Y]);
    check('逃生口：协调者未接管', s.ctx && s.ctx.on === false && s.ctx.restored === 0, JSON.stringify(s.ctx && { on: s.ctx.on, restored: s.ctx.restored }));
    check('逃生口：恢复后画面回来（均值 Δ≤' + MEAN_TOL + '）、PMREM 由旧监听重烘', Math.abs(s.mean - base.mean) <= MEAN_TOL && s.env.uuid !== base.env.uuid,
          `mean=${s.mean}/${base.mean}`);
    check('逃生口：零循环错误 / pageerror', s.loop.count === 0 && errs.length === 0, errs.slice(0, 2).join(' | '));
    await page.close();
  }
  }

  await browser.close(); server.close();
  const fails = results.filter(r => !r.ok).length;
  console.log(`\n[context-restore-guard] ${fails ? fails + ' FAILED' : 'ALL PASS'}（${results.length} 项）`);
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error('[context-restore-guard] 探针异常：', e); process.exit(2); });
