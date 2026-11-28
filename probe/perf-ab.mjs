// 固定条件性能 A/B（2026-11-28 · polish3）。浏览器脚本，**只在本机独占跑**，不进 verify 链。
//
// 用途：把"这个开关到底省没省"从感觉变成数字。固定 分辨率 / DPR / 机位 / 时段 / 天气 / 季节 / 画质档，
// 依次对照 基线 vs ?warm=par、?precompile=1、?instancing=0、?animlod=0、?postfx=full，
// 每组交错重复采样（A B C … A B C …，抵消机器温漂），记录 p50/p95 帧时间、长任务、draw/triangles、
// 启动到 bootDone 的耗时，输出 JSON，并对每个变体给出"是否超过重复采样噪声"的判断。
//
// 用法（仓库根目录）：
//   node probe/perf-ab.mjs                                  # 默认：1280×720 DPR1 tier=high hero 午 晴 夏，5 轮 × 8s
//   node probe/perf-ab.mjs --runs=7 --sample=10 --warmup=4 --variants=instancing0,animlod0
//   node probe/perf-ab.mjs --width=1920 --height=1080 --dpr=2 --tier=mid --time=dusk --weather=rain --season=autumn --view=bridge
//   node probe/perf-ab.mjs --cam=0,6,24 --target=0,2,0 --out=outputs/perf-ab/my-run.json
// 输出：默认 outputs/perf-ab/perf-ab-<时间戳>.json（outputs/ 已 gitignore）；控制台打印对照表。
//
// 噪声判据（judge）：对每个指标取各轮的 p50 / p95，变体中位数与基线中位数之差 |Δ| 必须同时超过
//   ① 绝对地板 floorMs（默认 0.25ms）② 相对地板 relFloor × 基线中位数（默认 3%）
//   ③ k × 合并 MAD×1.4826（两组各自轮间离散的稳健估计，k 默认 3）
// 才判 faster / slower，否则 noise。轮数 < 3 时一律 insufficient（不下结论）。
//
// ⚠️ 本脚本的参数解析与统计全是纯函数（下方 export），node 单测见 probe/perf-ab-unit.mjs；
//    浏览器部分只在作为入口执行时才跑（被 import 时零副作用）。
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const VARIANTS = Object.freeze([
  { id: 'base',        query: '' },
  { id: 'warmpar',     query: 'warm=par' },
  { id: 'precompile1', query: 'precompile=1' },
  { id: 'instancing0', query: 'instancing=0' },
  { id: 'animlod0',    query: 'animlod=0' },
  { id: 'postfxfull',  query: 'postfx=full' },
]);

export const DEFAULTS = Object.freeze({
  width: 1280, height: 720, dpr: 1, tier: 'high', view: 'hero', cam: null, target: null,
  time: 'noon', weather: 'clear', season: 'summer',
  runs: 5, warmup: 3, sample: 8, variants: VARIANTS.map(v => v.id),
  floorMs: 0.25, relFloor: 0.03, k: 3, out: null, bootMs: 600000,
});

const TIMES = ['morning', 'noon', 'dusk', 'night'];
const SEASONS = ['spring', 'summer', 'autumn', 'winter'];
const TIERS = ['low', 'mid', 'high'];

function parseVec3(s, key){
  const a = String(s).split(',').map(Number);
  if (a.length !== 3 || a.some(n => !Number.isFinite(n))) throw new Error(`--${key} 需要 x,y,z 三个数字：${s}`);
  return a;
}

/** 解析 argv（不含 node 与脚本路径）。未知参数 / 非法值直接抛错 —— 性能对照最怕"以为固定了其实没有"。 */
export function parseArgs(argv = []){
  const o = { ...DEFAULTS, variants: [...DEFAULTS.variants] };
  const ints = { width: [64, 7680], height: [64, 4320], runs: [1, 50], warmup: [0, 120], sample: [1, 300], bootMs: [1000, 3600000] };
  const nums = { dpr: [0.5, 4], floorMs: [0, 100], relFloor: [0, 1], k: [0, 20] };
  for (const raw of argv){
    const m = /^--([A-Za-z]+)(?:=(.*))?$/.exec(raw);
    if (!m) throw new Error('无法识别的参数：' + raw);
    const [, key, val = ''] = m;
    if (key in ints || key in nums){
      const n = Number(val), [lo, hi] = ints[key] || nums[key];
      if (!Number.isFinite(n) || n < lo || n > hi || (key in ints && !Number.isInteger(n)))
        throw new Error(`--${key} 超出范围 [${lo}, ${hi}]：${val}`);
      o[key] = n;
    } else if (key === 'tier'){
      if (!TIERS.includes(val)) throw new Error('--tier 只能是 ' + TIERS.join('/'));
      o.tier = val;
    } else if (key === 'time'){
      if (!TIMES.includes(val)) throw new Error('--time 只能是 ' + TIMES.join('/'));
      o.time = val;
    } else if (key === 'season'){
      if (!SEASONS.includes(val)) throw new Error('--season 只能是 ' + SEASONS.join('/'));
      o.season = val;
    } else if (key === 'weather' || key === 'view' || key === 'out'){
      if (!val) throw new Error(`--${key} 不能为空`);
      o[key] = val;
    } else if (key === 'cam' || key === 'target'){
      o[key] = parseVec3(val, key);
    } else if (key === 'variants'){
      const ids = val.split(',').map(s => s.trim()).filter(Boolean);
      const known = new Set(VARIANTS.map(v => v.id));
      const bad = ids.filter(id => !known.has(id));
      if (bad.length) throw new Error('未知变体：' + bad.join(',') + '（可选 ' + [...known].join(',') + '）');
      o.variants = ['base', ...ids.filter(id => id !== 'base')];
    } else throw new Error('未知参数 --' + key);
  }
  if ((o.cam && !o.target) || (!o.cam && o.target)) throw new Error('--cam 与 --target 必须成对给');
  if (!o.variants.includes('base')) o.variants.unshift('base');
  return o;
}

/** 变体 → 页面 URL（基线也带 intro=0 与 tier，保证除被测开关外查询串逐字相同）。 */
export function buildUrl(origin, opts, variantId){
  const v = VARIANTS.find(x => x.id === variantId);
  if (!v) throw new Error('未知变体 ' + variantId);
  const q = ['intro=0', 'tier=' + opts.tier];
  if (v.query) q.push(v.query);
  return origin.replace(/\/$/, '') + '/index.html?' + q.join('&');
}

/** 交错排程：第 r 轮依次跑所有变体；轮与轮之间把起始变体轮转一位，抵消"总在第一个跑"的偏差。 */
export function schedule(variants, runs){
  const out = [];
  for (let r = 0; r < runs; r++)
    for (let i = 0; i < variants.length; i++) out.push({ run: r, variant: variants[(i + r) % variants.length] });
  return out;
}

/** 线性插值分位数（与 numpy 默认 'linear' 一致）。空数组返回 NaN。 */
export function percentile(values, p){
  const a = values.filter(Number.isFinite).slice().sort((x, y) => x - y);
  if (!a.length) return NaN;
  const idx = (a.length - 1) * Math.min(1, Math.max(0, p / 100));
  const lo = Math.floor(idx), hi = Math.ceil(idx);
  return a[lo] + (a[hi] - a[lo]) * (idx - lo);
}
export const median = (v) => percentile(v, 50);
/** 中位数绝对偏差（未缩放）。 */
export function mad(values){
  const m = median(values);
  return median(values.map(x => Math.abs(x - m)));
}

/** 单轮汇总：帧间隔(ms) 列表 + 长任务 + 渲染计数。 */
export function summarizeRun(frameMs, { longTasks = [], draws = [], triangles = [] } = {}){
  const f = frameMs.filter(x => Number.isFinite(x) && x > 0);
  return {
    frames: f.length,
    p50: percentile(f, 50), p95: percentile(f, 95), max: f.length ? Math.max(...f) : NaN,
    fps: f.length ? 1000 / (f.reduce((s, x) => s + x, 0) / f.length) : NaN,
    longTasks: longTasks.length, longTaskMs: longTasks.reduce((s, x) => s + x, 0),
    draws: median(draws), triangles: median(triangles),
  };
}

/** 判一个指标：base / variant 是两组各轮的数值。返回 Δ、噪声门限与结论。 */
export function judge(base, variant, { floorMs = 0.25, relFloor = 0.03, k = 3, lowerIsBetter = true } = {}){
  const b = base.filter(Number.isFinite), v = variant.filter(Number.isFinite);
  if (b.length < 3 || v.length < 3) return { verdict: 'insufficient', delta: NaN, noise: NaN, baseMed: median(b), varMed: median(v) };
  const baseMed = median(b), varMed = median(v), delta = varMed - baseMed;
  const pooled = Math.sqrt((mad(b) ** 2 + mad(v) ** 2) / 2) * 1.4826;
  const noise = Math.max(floorMs, relFloor * Math.abs(baseMed), k * pooled);
  let verdict = 'noise';
  if (Math.abs(delta) > noise) verdict = (delta < 0) === lowerIsBetter ? 'faster' : 'slower';
  return { verdict, delta, noise, baseMed, varMed, rel: baseMed ? delta / baseMed : NaN };
}

/** 全部对照：runs = [{variant, summary}]。返回每个变体相对基线的 p50/p95/长任务/draw 判断。 */
export function compareAll(runs, opts = {}){
  const by = new Map();
  for (const r of runs){ if (!by.has(r.variant)) by.set(r.variant, []); by.get(r.variant).push(r.summary); }
  const base = by.get('base') || [];
  const col = (arr, key) => arr.map(s => s[key]);
  const out = {};
  for (const [id, arr] of by){
    if (id === 'base') continue;
    out[id] = {
      runs: arr.length,
      p50: judge(col(base, 'p50'), col(arr, 'p50'), opts),
      p95: judge(col(base, 'p95'), col(arr, 'p95'), opts),
      /* 长任务总时长没有"帧"的尺度 ⇒ 地板用 50ms，相对地板沿用 */
      longTaskMs: judge(col(base, 'longTaskMs'), col(arr, 'longTaskMs'), { ...opts, floorMs: 50 }),
      /* draw / triangles 是确定量（同场景同开关应逐帧相同）⇒ 地板 0、k 照旧，相对地板 0 */
      draws: judge(col(base, 'draws'), col(arr, 'draws'), { floorMs: 0, relFloor: 0, k: opts.k ?? 3 }),
      triangles: judge(col(base, 'triangles'), col(arr, 'triangles'), { floorMs: 0, relFloor: 0, k: opts.k ?? 3 }),
    };
  }
  return out;
}

export function formatTable(cmp){
  const fx = (j) => (Number.isFinite(j.delta) ? (j.delta >= 0 ? '+' : '') + j.delta.toFixed(2) : '  —') + ' ' + j.verdict;
  const rows = [['变体', 'Δp50(ms)', 'Δp95(ms)', 'Δ长任务(ms)', 'Δdraw', 'Δtri']];
  for (const [id, c] of Object.entries(cmp)) rows.push([id, fx(c.p50), fx(c.p95), fx(c.longTaskMs), fx(c.draws), fx(c.triangles)]);
  const w = rows[0].map((_, i) => Math.max(...rows.map(r => String(r[i]).length)));
  return rows.map(r => r.map((c, i) => String(c).padEnd(w[i])).join('  ')).join('\n');
}

/* ───────────────────────── 浏览器部分（仅作为入口执行时） ───────────────────────── */
async function measureOne(browser, origin, opts, variant){
  const ctx = await browser.newContext({ viewport: { width: opts.width, height: opts.height }, deviceScaleFactor: opts.dpr });
  const page = await ctx.newPage();
  page.setDefaultTimeout(opts.bootMs);
  const errs = [];
  page.on('pageerror', e => errs.push(String(e)));
  const t0 = Date.now();
  await page.goto(buildUrl(origin, opts, variant), { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.__garden && document.getElementById('loading').classList.contains('done'));
  await page.evaluate(async () => { await window.__garden.bootDonePromise; });
  const bootMs = Date.now() - t0;
  /* 固定条件：时段 / 天气 / 季节立刻设并等过渡收敛；机位先飞到命名机位，再按 --cam/--target 覆盖 */
  const fixed = await page.evaluate(async (o) => {
    const g = window.__garden, raf = () => new Promise(r => requestAnimationFrame(r));
    g.setEnv('season', o.season); g.setEnv('time', o.time); g.setEnv('weather', o.weather);
    let guard = 0; while (g.ENV.t < 1 && guard++ < 1200) await raf();
    if (o.view && g.gotoViewpoint) g.gotoViewpoint(o.view, 0.05);
    for (let i = 0; i < 30; i++) await raf();
    if (o.cam){ g.camera.position.set(...o.cam); g.controls.target.set(...o.target); g.controls.update(); }
    await raf();
    const p = g.camera.position, t = g.controls.target;
    return { converged: g.ENV.t >= 1, cam: [p.x, p.y, p.z].map(n => +n.toFixed(2)), target: [t.x, t.y, t.z].map(n => +n.toFixed(2)),
             env: { season: g.ENV.season, time: g.ENV.time, weather: g.ENV.weather },
             quality: g.qualityState ? g.qualityState() : null };
  }, opts);
  await page.waitForTimeout(opts.warmup * 1000);
  const raw = await page.evaluate(async (sec) => {
    const g = window.__garden, info = g.renderer.info;
    const frameMs = [], draws = [], triangles = [], longTasks = [];
    let po = null;
    try { po = new PerformanceObserver(l => { for (const e of l.getEntries()) longTasks.push(e.duration); }); po.observe({ type: 'longtask' }); } catch { /* 无 longtask 支持 */ }
    const end = performance.now() + sec * 1000;
    let last = performance.now();
    await new Promise(done => {
      const tick = (ts) => {
        frameMs.push(ts - last); last = ts;
        /* 渲染计数在本帧 animate 渲完之后读：rAF 回调排队之后再 setTimeout 0 */
        setTimeout(() => { draws.push(info.render.calls); triangles.push(info.render.triangles); }, 0);
        if (ts < end) requestAnimationFrame(tick); else done();
      };
      requestAnimationFrame(tick);
    });
    if (po) po.disconnect();
    frameMs.shift();   // 第一帧间隔含 evaluate 往返，不算
    return { frameMs, draws, triangles, longTasks, loopErrors: g.loopErrors ? g.loopErrors().count : null };
  }, opts.sample);
  await ctx.close();
  return { variant, bootMs, fixed, errors: errs.length + (raw.loopErrors || 0),
           summary: { ...summarizeRun(raw.frameMs, raw), bootMs } };
}

async function main(){
  const opts = parseArgs(process.argv.slice(2));
  const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
  const { createRequire } = await import('node:module');
  const { chromium } = createRequire(import.meta.url)('playwright');
  const { launchChromium, listenEphemeral, makeStaticServer } = await import('./_harness.mjs');
  const server = makeStaticServer(ROOT);
  const port = await listenEphemeral(server);
  const origin = 'http://127.0.0.1:' + port;
  const browser = await launchChromium(chromium);
  const plan = schedule(opts.variants, opts.runs);
  const runs = [];
  try {
    for (const [i, step] of plan.entries()){
      const r = await measureOne(browser, origin, opts, step.variant);
      runs.push({ run: step.run, ...r });
      const s = r.summary;
      console.log(`[perf-ab] ${i + 1}/${plan.length} run${step.run} ${step.variant.padEnd(12)} p50=${s.p50.toFixed(2)} p95=${s.p95.toFixed(2)} long=${s.longTaskMs.toFixed(0)}ms draw=${s.draws} tri=${s.triangles} boot=${r.bootMs}ms err=${r.errors}`);
    }
  } finally { await browser.close(); server.close(); }
  const comparison = compareAll(runs, opts);
  const report = { tool: 'probe/perf-ab.mjs', at: new Date().toISOString(), argv: process.argv.slice(2), opts,
                   host: { platform: process.platform, node: process.version }, runs, comparison };
  const out = opts.out || path.join('outputs', 'perf-ab', 'perf-ab-' + report.at.replace(/[:.]/g, '-') + '.json');
  fs.mkdirSync(path.dirname(path.resolve(ROOT, out)), { recursive: true });
  fs.writeFileSync(path.resolve(ROOT, out), JSON.stringify(report, null, 2));
  console.log('\n' + formatTable(comparison));
  console.log('\n[perf-ab] JSON → ' + out);
  if (runs.some(r => r.errors)) { console.error('[perf-ab] ✗ 有轮次出现页面/循环报错，结论不可信'); process.exitCode = 1; }
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) main().catch(e => { console.error(e); process.exit(1); });
