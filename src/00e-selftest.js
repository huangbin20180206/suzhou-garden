/* ══ 真机 / 真 GPU 一键自测页（2026-11-29 · polish5 第 4 项）══════════════════════════
   用法：手机或电脑打开 `<站点>/?selftest=1`（`&min=3` 缩短到 3 分钟），保持亮屏，等结束，点「复制报告」。
   不加参数时：11-loop 只做一次正则判断，本模块**不加载**（动态 import），零开销。

   跑什么：固定 夏 · 午 · 晴，依次巡游 6 个代表性机位，每分钟一段；
   采什么：设备 / 浏览器 / GPU renderer / DPR / 分辨率 / 画质档；每段帧时间 p50 / p95 / max；
          每段长任务；结束时 `__garden.health()`；GL 丢失次数；错误计数；内存（Chrome 有 performance.memory）。
   结论：整体 p95、后段比前段的 p95 漂移（发热降频的代理指标）、GL 丢失、错误。

   纯函数（parse / 统计 / 报告 / 摘要 / 设备分类）在上半部分，node 单测 probe/selftest-unit.mjs 直接驱动；
   下半部分 startSelftest 才碰 DOM。本模块顶层不访问任何浏览器全局。
   报告**只在本机生成**：不发任何网络请求，由用户自己复制 / 下载后交出。 */

// /2 起保留前台长帧并在后台立即中止；旧 /1 数据须重新采样后用于预算。
export const SELFTEST_SCHEMA = 'suzhou-garden-selftest/2';
export const SELFTEST_SCENES = ['overview', 'hall', 'bridge', 'koi', 'pavilion', 'stele'];
export const SELFTEST_ENV = { season: 'summer', time: 'noon', weather: 'clear' };
export const SELFTEST_DEFAULT_MIN = 10;

/** `?selftest=1[&min=N]` ⇒ { on, min }。只认 selftest=1；min 夹在 1~30，非法回默认 10。 */
export function parseSelftestParam(search){
  const s = String(search || '');
  const on = /[?&]selftest=1(?:&|#|$)/.test(s);
  const m = /[?&]min=([^&#]*)/.exec(s);
  let min = m ? Math.round(+decodeURIComponent(m[1])) : SELFTEST_DEFAULT_MIN;
  if (!Number.isFinite(min) || min < 1) min = SELFTEST_DEFAULT_MIN;
  return { on, min: Math.min(30, min) };
}

/** 每分钟一段，机位按 SELFTEST_SCENES 轮转。 */
export function planSegments(min){
  return Array.from({ length: min }, (_, i) => ({ index: i, scene: SELFTEST_SCENES[i % SELFTEST_SCENES.length] }));
}

/** 线性插值分位数（与 00c-ux percentile 同口径；输入须已升序）。 */
export function quantile(sorted, q){
  if (!sorted.length) return 0;
  const pos = (sorted.length - 1) * q, lo = Math.floor(pos), hi = Math.ceil(pos);
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (pos - lo);
}

const r1 = (x) => Math.round(x * 10) / 10;

/** 一段可见期间帧间隔（ms）⇒ { n, p50, p95, max, fps, gaps }。
    后台由 visibilitychange/pagehide 中止采样；长帧也可能是前台真实停顿，必须计入统计。
    gaps 沿用报告字段，记录 >1000ms 的长帧数量，不再将它们从分位和 FPS 分母剔除。 */
export function frameStats(deltas){
  const s = (deltas || []).filter(d => Number.isFinite(d) && d > 0).sort((a, b) => a - b);
  const total = s.reduce((a, b) => a + b, 0);
  return { n: s.length, p50: r1(quantile(s, 0.5)), p95: r1(quantile(s, 0.95)), max: r1(s.length ? s[s.length - 1] : 0),
           fps: total > 0 ? r1(s.length * 1000 / total) : 0, gaps: s.filter(d => d > 1000).length };
}

/** 后段 / 前段 p95 之比（前后各取 1/3，至少 1 段）；段数 <2 ⇒ null。>1.3 视作"后段明显变慢"。 */
export function p95Drift(segments){
  const v = (segments || []).map(s => s.p95).filter(x => x > 0);
  if (v.length < 2) return null;
  const k = Math.max(1, Math.floor(v.length / 3));
  const avg = (a) => a.reduce((x, y) => x + y, 0) / a.length;
  const head = avg(v.slice(0, k)), tail = avg(v.slice(-k));
  return head > 0 ? Math.round(tail / head * 100) / 100 : null;
}

/** 设备类别（perf-budget 按它分桶）：ios / android-low / android / desktop-gpu / desktop-soft。 */
export function classifyDevice({ ua = '', renderer: gpuStr = '', memoryGB = null, cores = null, maxTouch = 0 } = {}){
  const u = String(ua), g = String(gpuStr).toLowerCase();
  if (/iPhone|iPad|iPod/.test(u) || (/Macintosh/.test(u) && maxTouch > 1)) return 'ios';
  if (/Android/.test(u)){
    const low = (memoryGB != null && memoryGB <= 4) || (cores != null && cores <= 4) ||
                /mali-[gt]?[0-7]\d\b|adreno \(tm\) [1-5]\d\d\b|powervr/.test(g);
    return low ? 'android-low' : 'android';
  }
  if (/swiftshader|llvmpipe|software|basic render/.test(g)) return 'desktop-soft';
  return 'desktop-gpu';
}

export const DRIFT_WARN = 1.3;

/** 结论：{ level: good|ok|poor|incomplete, notes: [中文] }。阈值按 30fps / 20fps 的 p95 帧时间。 */
export function verdictOf({ overall, drift, glLost = 0, errors = 0, incomplete = false }){
  if (incomplete || overall.n === 0 || !Number.isFinite(overall.p95) || overall.p95 <= 0)
    return { level: 'incomplete', notes: ['采样未完成，请保持亮屏重新自测'] };
  const notes = [];
  let level = overall.p95 <= 33.4 ? 'good' : overall.p95 <= 50 ? 'ok' : 'poor';
  notes.push(level === 'good' ? '流畅' : level === 'ok' ? '可用但偶有卡顿' : '偏卡');
  if (drift != null && drift > DRIFT_WARN){ notes.push(`后段比前段慢 ${Math.round((drift - 1) * 100)}%（疑似发热降频）`); if (level === 'good') level = 'ok'; }
  if (glLost > 0){ notes.push(`WebGL 上下文丢失 ${glLost} 次`); level = 'poor'; }
  if (errors > 0){ notes.push(`运行错误 ${errors} 次`); if (level === 'good') level = 'ok'; }
  return { level, notes };
}

/** 组装报告（纯函数）。segDeltas：每段帧间隔数组；segLong：每段长任务 { count, ms }。 */
export function buildReport({ meta = {}, segDeltas = [], segLong = [], scenes = [], health = null, memory = null, startedAt = '', durationSec = 0, aborted = false }){
  const segments = segDeltas.map((d, i) => ({ scene: scenes[i] || null, ...frameStats(d),
    longTasks: segLong[i] ? segLong[i].count : 0, longMs: segLong[i] ? Math.round(segLong[i].ms) : 0 }));
  const overall = frameStats(segDeltas.flat());
  const drift = p95Drift(segments);
  const glLost = health && health.gl ? health.gl.lost || 0 : 0;
  const e = health && health.errors ? health.errors : {};
  const errors = (e.uncaught || 0) + (e.rejections || 0) + (e.loop || 0);
  const device = classifyDevice(meta);
  return {
    schema: SELFTEST_SCHEMA, startedAt, durationSec: Math.round(durationSec), aborted: !!aborted,
    device, meta, env: { ...SELFTEST_ENV },
    overall, drift, segments,
    longTasks: { count: segments.reduce((a, s) => a + s.longTasks, 0), ms: segments.reduce((a, s) => a + s.longMs, 0) },
    gl: health && health.gl ? health.gl : { lost: 0, restored: 0 },
    errors: { uncaught: e.uncaught || 0, rejections: e.rejections || 0, loop: e.loop || 0 },
    memory, boot: health && health.boot ? health.boot : null,
    verdict: verdictOf({ overall, drift, glLost, errors, incomplete: aborted || !segments.length || segments.some(s => !s.n) }),
  };
}

/** 一行中文摘要（贴在 JSON 前面，人一眼能读）。 */
export function summaryLine(rep){
  const m = rep.meta || {};
  const d = rep.drift == null ? '—' : `×${rep.drift}`;
  return `【园林自测】${rep.verdict.notes.join('，')}｜${rep.device}｜${m.renderer || '未知 GPU'}｜画质 ${m.tier || '?'}｜` +
         `${m.width || '?'}×${m.height || '?'}@${m.dpr || '?'}x｜p50 ${rep.overall.p50}ms p95 ${rep.overall.p95}ms（${rep.overall.fps}fps）｜` +
         `漂移 ${d}｜长任务 ${rep.longTasks.count}｜GL 丢失 ${rep.gl.lost}｜错误 ${rep.errors.uncaught + rep.errors.rejections + rep.errors.loop}｜${Math.round(rep.durationSec / 60)} 分钟${rep.aborted ? '（中途结束）' : ''}`;
}

/** 复制用文本：摘要一行 + 紧凑 JSON 一行。 */
export function clipboardText(rep){
  return summaryLine(rep) + '\n' + JSON.stringify(rep);
}

/* ════════════════ 以下碰 DOM：只在 ?selftest=1 时由 11-loop 动态 import 后调用 ════════════════ */

const CSS = `
#selftest{position:fixed;left:50%;top:12px;transform:translateX(-50%);z-index:50;width:min(92vw,520px);
  background:rgba(20,22,20,.88);color:#f3efe4;font:15px/1.5 system-ui,-apple-system,"PingFang SC","Microsoft YaHei",sans-serif;
  border-radius:12px;padding:14px 16px;box-shadow:0 6px 24px rgba(0,0,0,.35);pointer-events:auto}
#selftest .bar{height:10px;border-radius:5px;background:rgba(255,255,255,.15);overflow:hidden;margin:8px 0}
#selftest .bar i{display:block;height:100%;width:0;background:#c8a25a;transition:width .5s}
#selftest .big{display:block;width:100%;margin-top:10px;padding:14px;font-size:18px;font-weight:600;border:0;border-radius:10px;
  background:#c8a25a;color:#1b1b18;cursor:pointer}
#selftest .sub{display:block;width:100%;margin-top:8px;padding:10px;font-size:15px;border:1px solid rgba(255,255,255,.3);
  border-radius:10px;background:transparent;color:#f3efe4;cursor:pointer}
#selftest pre{white-space:pre-wrap;word-break:break-all;font-size:12px;max-height:30vh;overflow:auto;margin:8px 0 0;opacity:.85}`;

function deviceMeta(g){
  const nav = navigator, r = g.renderer;
  let gpuName = '', vendor = '';
  try {
    const gl = r.getContext(), ext = gl.getExtension('WEBGL_debug_renderer_info');
    gpuName = ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER);
    vendor = ext ? gl.getParameter(ext.UNMASKED_VENDOR_WEBGL) : gl.getParameter(gl.VENDOR);
  } catch { /* 读不到就留空 */ }
  let tier = '?';
  try { const q = g.qualityState && g.qualityState(); if (q) tier = `${q.tier}${q.level != null ? '/QOS L' + q.level : ''}`; } catch { /* 只读 */ }
  return {
    ua: nav.userAgent, platform: nav.platform || '', lang: nav.language || '',
    cores: nav.hardwareConcurrency || null, memoryGB: nav.deviceMemory || null, maxTouch: nav.maxTouchPoints || 0,
    renderer: gpuName, vendor, dpr: Math.round((window.devicePixelRatio || 1) * 100) / 100,
    width: window.innerWidth, height: window.innerHeight,
    canvas: r && r.domElement ? `${r.domElement.width}×${r.domElement.height}` : '',
    tier, url: location.pathname + location.search,
  };
}

export function startSelftest(g, { search = '' } = {}){
  const { min } = parseSelftestParam(search);
  const plan = planSegments(min);
  const SEG_MS = 60000;
  const style = document.createElement('style'); style.textContent = CSS; document.head.appendChild(style);
  const box = document.createElement('div'); box.id = 'selftest';
  box.innerHTML = `<b>园林自测</b>　<span class="msg">请保持亮屏，约 ${min} 分钟。期间不用操作。</span>
    <div class="bar"><i></i></div><div class="sub-msg" style="opacity:.8;font-size:13px"></div>`;
  document.body.appendChild(box);
  const msg = box.querySelector('.msg'), bar = box.querySelector('.bar i'), subMsg = box.querySelector('.sub-msg');

  /* 固定条件 */
  try {
    for (const [k, v] of Object.entries(SELFTEST_ENV)) g.setEnv(k, v);
  } catch (e) { console.warn('[selftest] setEnv 失败', e); }

  /* 长任务 */
  const segLong = plan.map(() => ({ count: 0, ms: 0 }));
  let seg = 0;
  let obs = null;
  try {
    const PO = globalThis.PerformanceObserver;   // eslint 全局表没有它（同 11-loop 的取法）
    obs = new PO((list) => { for (const e of list.getEntries()){ const s = segLong[Math.min(seg, segLong.length - 1)]; s.count++; s.ms += e.duration; } });
    obs.observe({ type: 'longtask', buffered: false });
  } catch { obs = null; }

  const segDeltas = plan.map(() => []);
  const t0 = performance.now(), startedAt = new Date().toISOString();
  let last = t0, done = false, raf = 0;
  const goto = (i) => { try { g.gotoViewpoint(plan[i].scene, 2.0); } catch (e) { console.warn('[selftest] 机位', plan[i].scene, e); } };
  goto(0);

  const finish = (aborted) => {
    if (done) return; done = true;
    cancelAnimationFrame(raf);
    document.removeEventListener('visibilitychange', onVisibility);
    window.removeEventListener('pagehide', onPagehide);
    try { obs && obs.disconnect(); } catch { /* 已断 */ }
    let health = null, memory = null;
    try { health = g.health ? g.health(10) : null; } catch { /* 只读 */ }
    try {
      const pm = performance.memory;
      memory = { jsHeapMB: pm ? Math.round(pm.usedJSHeapSize / 1048576) : null,
                 geometries: g.renderer.info.memory.geometries, textures: g.renderer.info.memory.textures };
    } catch { /* 只读 */ }
    const used = aborted ? seg + 1 : plan.length;
    const rep = buildReport({ meta: deviceMeta(g), segDeltas: segDeltas.slice(0, used), segLong: segLong.slice(0, used),
      scenes: plan.slice(0, used).map(p => p.scene), health, memory, startedAt,
      durationSec: (performance.now() - t0) / 1000, aborted });
    window.__selftestReport = rep;
    render(rep);
  };

  const render = (rep) => {
    const text = clipboardText(rep);
    bar.style.width = '100%';
    msg.textContent = '自测完成：' + rep.verdict.notes.join('，');
    subMsg.textContent = `p50 ${rep.overall.p50}ms · p95 ${rep.overall.p95}ms · 漂移 ${rep.drift == null ? '—' : '×' + rep.drift} · ${rep.device}`;
    const copy = document.createElement('button'); copy.className = 'big'; copy.textContent = '复制报告';
    const dl = document.createElement('button'); dl.className = 'sub'; dl.textContent = '下载报告';
    const pre = document.createElement('pre'); pre.textContent = text;
    copy.onclick = async () => {
      let ok = false;
      try { await navigator.clipboard.writeText(text); ok = true; } catch { /* 退回选中复制 */ }
      if (!ok){
        try {
          const ta = document.createElement('textarea'); ta.value = text; document.body.appendChild(ta); ta.select();
          ok = document.execCommand('copy'); ta.remove();
        } catch { /* 仍失败就让人手动选 */ }
      }
      copy.textContent = ok ? '已复制 ✓ 粘贴给 Hark 即可' : '复制失败：请长按下面的文字全选复制';
    };
    dl.onclick = () => {
      const a = document.createElement('a');
      const href = URL.createObjectURL(new Blob([JSON.stringify(rep, null, 2)], { type: 'application/json' }));
      a.href = href;
      a.download = `garden-selftest-${rep.device}-${startedAt.slice(0, 19).replace(/[:T]/g, '')}.json`;
      document.body.appendChild(a); a.click(); a.remove();
      // 等浏览器开始读取下载再回收，重复下载不把 Blob 留到页面卸载。
      setTimeout(() => URL.revokeObjectURL(href), 1000);
    };
    box.append(copy, dl, pre);
  };

  const tick = () => {
    if (done) return;
    // RAF 的共享帧时间可能早于本帧内创建的 t0；采样与起点同读单调时钟，避免负段索引。
    const now = performance.now();
    const d = now - last; last = now;
    const el = now - t0;
    const k = Math.floor(el / SEG_MS);
    // 本次间隔起于旧段，换机位或结束前也要计入；否则 59.9s→61.4s 的卡顿会消失。
    segDeltas[seg].push(d);
    if (k >= plan.length){ finish(false); return; }
    if (k !== seg){ seg = k; goto(k); }
    bar.style.width = (el / (SEG_MS * plan.length) * 100).toFixed(1) + '%';
    const left = Math.max(0, Math.ceil((SEG_MS * plan.length - el) / 60000));
    subMsg.textContent = `第 ${seg + 1}/${plan.length} 段 · ${plan[seg].scene} · 约剩 ${left} 分钟`;
    raf = requestAnimationFrame(tick);
  };
  // 可见性事件才是后台证据；中止后不再补计墙钟或继续输出“完整”报告。
  const onVisibility = () => { if (document.hidden) finish(true); };
  const onPagehide = () => finish(true);
  document.addEventListener('visibilitychange', onVisibility);
  window.addEventListener('pagehide', onPagehide);
  // 时长从 t0 起算，首个 RAF 也必须记录；否则首帧前的前台停顿只算时长、不进统计。
  if (document.hidden) finish(true);
  else raf = requestAnimationFrame(tick);
  return { finish: () => finish(true) };
}
