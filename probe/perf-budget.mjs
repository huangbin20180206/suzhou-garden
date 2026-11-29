// 帧时间 p95 预算（2026-11-29 · polish5 第 4 项）—— 纯 node，读真机自测报告（?selftest=1 的「复制 / 下载报告」）。
//
// 用法：
//   node probe/perf-budget.mjs                      # 无参：检查基线文件本身的形状（CI / verify 里跑这个）
//   node probe/perf-budget.mjs --check a.json b.txt # 用基线检查报告：超预算 ⇒ 红；基线 pending ⇒ 只提示不判红
//   node probe/perf-budget.mjs --update a.json …    # 用报告生成 / 更新基线（每类取最差 p95 × 1.25 余量，向上取整到 ms）
//
// 报告文件可以是：下载的 JSON；或「复制报告」得到的两行文本（第一行中文摘要、第二行 JSON）；
//   一个文件里多份也行（每行一个 JSON）。
// 设备类别（src/00e-selftest.js classifyDevice）：desktop-gpu / ios / android-low（另有 android / desktop-soft，
//   后两类只记录不设预算 —— desktop-soft 是软渲染，没有意义；android 中高端先并入观察）。
// 基线：probe/_baseline/perf-budget.json。还没有真机数据时 status = "pending-device-data"。
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { SELFTEST_SCHEMA, DRIFT_WARN } from '../src/00e-selftest.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const BASELINE_PATH = path.join(ROOT, 'probe', '_baseline', 'perf-budget.json');
export const BUDGET_CLASSES = ['desktop-gpu', 'ios', 'android-low'];
export const PENDING = 'pending-device-data';
export const MARGIN = 1.25;

/** 占位基线（还没有真机数据）。 */
export function pendingBaseline(){
  return {
    schema: 'suzhou-garden-perf-budget/1',
    note: '帧时间 p95 预算（ms）。由 node probe/perf-budget.mjs --update <自测报告…> 生成；pending 类只提示不判红。',
    classes: Object.fromEntries(BUDGET_CLASSES.map(c => [c, { status: PENDING, p95Ms: null, driftMax: null, samples: 0, devices: [] }])),
  };
}

/** 从文本里抽出所有自测报告对象（容忍摘要行、多份、带缩进的下载 JSON）。 */
export function parseReports(text){
  const s = String(text).trim();
  const out = [];
  const take = (o) => { if (o && o.schema === SELFTEST_SCHEMA) out.push(o); };
  try { const o = JSON.parse(s); Array.isArray(o) ? o.forEach(take) : take(o); return out; } catch { /* 不是单个 JSON，逐行试 */ }
  for (const line of s.split('\n')){
    const t = line.trim();
    if (!t.startsWith('{')) continue;
    try { take(JSON.parse(t)); } catch { /* 摘要或残行 */ }
  }
  return out;
}

/** 基线形状校验：返回问题列表。 */
export function validateBaseline(b){
  const p = [];
  if (!b || typeof b !== 'object' || !b.classes) return ['基线缺 classes'];
  for (const c of BUDGET_CLASSES){
    const e = b.classes[c];
    if (!e){ p.push(`缺类别 ${c}`); continue; }
    if (e.status === PENDING){ if (e.p95Ms != null) p.push(`${c} 是 pending 却带了 p95Ms`); continue; }
    if (e.status !== 'measured') p.push(`${c} 的 status 非法：${e.status}`);
    if (!(e.p95Ms > 0)) p.push(`${c} 的 p95Ms 必须 > 0`);
    if (!(e.samples >= 1)) p.push(`${c} 的 samples 必须 ≥ 1`);
  }
  return p;
}

/** 由报告生成基线：每类最差 overall.p95 × MARGIN 向上取整；最差漂移 × 1.1（至少 DRIFT_WARN）。中途结束的报告不用。 */
export function updateBaseline(base, reports){
  const b = JSON.parse(JSON.stringify(base || pendingBaseline()));
  for (const c of BUDGET_CLASSES){
    const rs = reports.filter(r => r.device === c && !r.aborted && r.overall && r.overall.p95 > 0);
    if (!rs.length) continue;
    const worst = Math.max(...rs.map(r => r.overall.p95));
    const drifts = rs.map(r => r.drift).filter(x => x != null);
    b.classes[c] = {
      status: 'measured',
      p95Ms: Math.ceil(worst * MARGIN),
      driftMax: Math.round(Math.max(DRIFT_WARN, ...(drifts.length ? [Math.max(...drifts) * 1.1] : [])) * 100) / 100,
      samples: rs.length,
      devices: [...new Set(rs.map(r => (r.meta && r.meta.renderer) || '?'))].slice(0, 8),
    };
  }
  return b;
}

/** 用基线检查报告：{ fails: [...], notes: [...] }。pending 类只进 notes。 */
export function checkReports(base, reports){
  const fails = [], notes = [];
  for (const r of reports){
    const tag = `${r.device}｜${(r.meta && r.meta.renderer) || '?'}`;
    const e = base.classes && base.classes[r.device];
    if (!e){ notes.push(`${tag}：类别不设预算，只记录（p95 ${r.overall.p95}ms）`); continue; }
    if (e.status === PENDING){ notes.push(`${tag}：基线待真机数据（${PENDING}），本次 p95 ${r.overall.p95}ms 只提示不判红`); continue; }
    if (r.aborted) notes.push(`${tag}：报告是中途结束的，结论仅供参考`);
    if (r.overall.p95 > e.p95Ms) fails.push(`${tag}：p95 ${r.overall.p95}ms 超预算 ${e.p95Ms}ms`);
    else notes.push(`${tag}：p95 ${r.overall.p95}ms ≤ 预算 ${e.p95Ms}ms ✓`);
    if (r.drift != null && e.driftMax != null && r.drift > e.driftMax) fails.push(`${tag}：后段 / 前段 p95 漂移 ×${r.drift} 超上限 ×${e.driftMax}（发热降频）`);
    if (r.gl && r.gl.lost > 0) fails.push(`${tag}：WebGL 上下文丢失 ${r.gl.lost} 次`);
  }
  return { fails, notes };
}

function main(argv){
  const mode = argv[0] === '--check' ? 'check' : argv[0] === '--update' ? 'update' : 'shape';
  const files = mode === 'shape' ? [] : argv.slice(1);
  const base = fs.existsSync(BASELINE_PATH) ? JSON.parse(fs.readFileSync(BASELINE_PATH, 'utf8')) : null;
  if (mode === 'shape'){
    if (!base){ console.error(`  ✗ 基线不存在：${path.relative(ROOT, BASELINE_PATH)}`); return 1; }
    const p = validateBaseline(base);
    for (const x of p) console.error('  ✗ ' + x);
    const pend = BUDGET_CLASSES.filter(c => base.classes[c] && base.classes[c].status === PENDING);
    if (pend.length) console.log(`  ⚠ 待真机数据：${pend.join('、')}（只提示，不判红）`);
    console.log(p.length ? `[perf-budget] FAILED：${p.length} 项` : '[perf-budget] ALL PASS（基线形状）');
    return p.length ? 1 : 0;
  }
  if (!files.length){ console.error('[perf-budget] 需要至少一份报告文件'); return 1; }
  const reports = files.flatMap(f => parseReports(fs.readFileSync(f, 'utf8')));
  if (!reports.length){ console.error('[perf-budget] ✗ 文件里没有找到自测报告（schema ' + SELFTEST_SCHEMA + '）'); return 1; }
  if (mode === 'update'){
    const nb = updateBaseline(base || pendingBaseline(), reports);
    fs.writeFileSync(BASELINE_PATH, JSON.stringify(nb, null, 2) + '\n');
    for (const c of BUDGET_CLASSES) console.log(`  ${c}: ${nb.classes[c].status} ${nb.classes[c].p95Ms ?? ''}`);
    console.log(`[perf-budget] 已更新基线（${reports.length} 份报告）`);
    return 0;
  }
  const { fails, notes } = checkReports(base || pendingBaseline(), reports);
  for (const n of notes) console.log('  · ' + n);
  for (const f of fails) console.log('  ✗ ' + f);
  console.log(fails.length ? `[perf-budget] FAILED：${fails.length} 项` : `[perf-budget] ALL PASS（${reports.length} 份报告）`);
  return fails.length ? 1 : 0;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) process.exitCode = main(process.argv.slice(2));
