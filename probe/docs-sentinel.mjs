// 文档哨兵 docs-sentinel（2026-12-17 · 治理第 1 周）—— 纯 node / 只读文本 / <1s / 不开浏览器。
//
// ── 为什么要有这一门 ──────────────────────────────────────────────────────────
// 文档漂移是这个仓库最反复的事故（README 写 56 项而 smoke 已 57；GATE 数从 30 漂到 98；
// 29 篇 HANDOFF 堆在 docs/ 顶层没人知道哪篇还有效）。人工"记得同步"已被证伪，所以把契约
// 变成机器判据。规则原文在 AGENTS.md（§0/§3/§5），这里只核对、不发明新规矩：
//   S1 AGENTS.md 存在、≤200 行、六段齐全（它是唯一常驻契约；超了就得拆，不许无限膨胀）
//   S2 CLAUDE.md 是薄壳：≤12 行、引用 @AGENTS.md、不再承载旧规则正文
//   S3 docs/STATUS.md 存在且是 active 现行文档（当前版本/基线/已知红门的唯一入口）
//   S4 docs/ 顶层每篇 .md 首行都是合法状态头且 status=active；顶层不得出现 HANDOFF-*.md（新 HANDOFF 禁令）
//   S5 docs/archive/ 存在且非空；其下每篇 .md 首行合法且 status ∈ {archived, superseded}
//   S6 数字哨兵：活文档（docs 顶层 + AGENTS.md）里的门数口径数字必须等于真值
//      （真值来自 probe/verify-all.mjs 的 SUITES / QUICK、probe/_gate-tags.mjs、磁盘上的 probe/*.mjs 与 src/*.js）
//      并要求 STATUS.md 至少命中一处 —— 否则"0 处命中所以全过"就是假绿
//   S7 活文档（docs 顶层 + AGENTS.md / README.md / CLAUDE.md）里写出的 docs/….md 路径必须真实存在
//      （通配 `*`、占位 `<…>` 不计；刻意举反例的「例如 docs/unrelated.md」请放进代码反引号外的探针，不进活文档）
//   S8 自检：对真实文本做变异（数字改错 / 去状态头 / 归档写 active / 顶层放 HANDOFF / 薄壳变胖 / 断链…），
//      每一种变异都必须让 audit() 报红 —— 否则这道门本身是假绿
// 另：`node probe/docs-sentinel.mjs --branch` 额外做「分支落后自检」：读本地 origin/master，
//  HEAD 落后就 exit 1（不联网、不 fetch；开工前仍应先 `git fetch origin`，见 AGENTS.md §1）。
//
// 为什么状态头必须是字面第一行：机器只认第一行，写在标题下面就等于没写；
// 为什么豁免 docs/gate-evidence/：那是取证产物（截图/日志），不是说明文档。
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { GATE_TAGS } from './_gate-tags.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const HEADER_RE = /^<!-- status: (active|archived|superseded) · last-verified: (\d{4}-\d{2}-\d{2}) · owner: ([^<>]{1,40}?) -->$/;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function realDate(s){
  if (!DATE_RE.test(s)) return false;
  const d = new Date(s + 'T00:00:00Z');
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
}

/** 解析真值（全部从磁盘现读，不信任任何文档里的旧数）。 */
export function readTruth(root = ROOT){
  const va = fs.readFileSync(path.join(root, 'probe/verify-all.mjs'), 'utf8');
  const sa = va.indexOf('const SUITES = ['), sb = va.indexOf('\n];', sa);
  if (sa < 0 || sb < 0) throw new Error('verify-all.mjs 里找不到 SUITES 区块');
  const suites = [...va.slice(sa, sb).matchAll(/\['([^']+)',\s*'(probe\/[^']+)'\]/g)].map(m => m[2]);
  const qa = va.indexOf('const QUICK = new Set(['), qb = va.indexOf(']);', qa);
  if (qa < 0 || qb < 0) throw new Error('verify-all.mjs 里找不到 QUICK 区块');
  const quick = [...va.slice(qa, qb).matchAll(/'(probe\/[^']+)'/g)].map(m => m[1]);
  if (!suites.length || !quick.length) throw new Error('SUITES / QUICK 解析为空');
  const probes = fs.readdirSync(path.join(root, 'probe')).filter(f => f.endsWith('.mjs')).length;
  const srcs = fs.readdirSync(path.join(root, 'src')).filter(f => f.endsWith('.js')).length;
  const tiers = { node: 0, logic: 0, pixel: 0 };
  for (const p of suites){
    const t = GATE_TAGS[p];
    if (!t) throw new Error(`SUITES 里的 ${p} 没有 logic/pixel 标签`);
    if (t.tag === 'pixel') tiers.pixel++; else if (t.browser) tiers.logic++; else tiers.node++;
  }
  return { gates: suites.length, quick: quick.length, probes, srcs, tiers, suites, quickList: quick };
}

/** 从磁盘读成可审计的模型（自检时对副本做变异，不碰磁盘）。 */
export function readModel(root = ROOT){
  const rd = (p) => { try { return fs.readFileSync(path.join(root, p), 'utf8'); } catch { return null; } };
  const docs = {};
  const docsDir = path.join(root, 'docs');
  if (fs.existsSync(docsDir)) for (const f of fs.readdirSync(docsDir)) {
    if (f.endsWith('.md')) docs[f] = rd('docs/' + f);
  }
  const archive = {};
  const arcDir = path.join(root, 'docs', 'archive');
  if (fs.existsSync(arcDir)) for (const f of fs.readdirSync(arcDir)) {
    if (f.endsWith('.md')) archive[f] = rd('docs/archive/' + f);
  }
  const exists = new Set(Object.keys(docs).map(f => 'docs/' + f));
  for (const f of Object.keys(archive)) exists.add('docs/archive/' + f);
  return { agents: rd('AGENTS.md'), claude: rd('CLAUDE.md'), readme: rd('README.md'), docs, archive, exists, truth: readTruth(root) };
}

const lines = (s) => (s == null ? [] : s.replace(/\r\n/g, '\n').split('\n'));
const trimEnd = (s) => s.replace(/\s+$/, '');

/** 活文档里的数字口径 → 真值。返回 [{file,line,got,want,text}]。 */
export function numberHits(model){
  const t = model.truth;
  const rules = [
    { re: /(\d+)\s*道(?:自动化|自动)?检查/g, want: t.gates, label: '全量门数' },
    { re: /(\d+)\s*道门/g, want: t.gates, label: '全量门数' },
    { re: /门禁\s*\**\s*(\d+)\s*道/g, want: t.gates, label: '全量门数' },
    { re: /(\d+)\s*道快门/g, want: t.quick, label: '快门数' },
    { re: /探针\s*(\d+)\s*个\s*\.mjs/g, want: t.probes, label: '探针文件数' },
    { re: /场景代码\s*(\d+)\s*个模块/g, want: t.srcs, label: '模块数' },
  ];
  const out = [];
  const scan = (file, text) => lines(text).forEach((l, i) => {
    for (const r of rules) for (const m of l.matchAll(r.re)) out.push({ file, line: i + 1, got: +m[1], want: r.want, label: r.label, text: m[0] });
  });
  for (const [f, text] of Object.entries(model.docs || {})) scan('docs/' + f, text);
  scan('AGENTS.md', model.agents);
  return out;
}

/** 活文档里点名的 docs/….md 路径（跳过通配 / 占位 / 省略号）。 */
export function docLinks(model){
  const out = [];
  const re = /docs\/([A-Za-z0-9_./\u4e00-\u9fff-]+\.md)/g;
  const scan = (file, text) => lines(text).forEach((l, i) => {
    for (const m of l.matchAll(re)){
      const tok = m[0];
      if (/[*<>{}\u2026]/.test(tok) || tok.includes('…')) continue;
      out.push({ file, line: i + 1, target: tok, ok: model.exists.has(tok) });
    }
  });
  for (const [f, text] of Object.entries(model.docs || {})) scan('docs/' + f, text);
  for (const f of ['AGENTS.md', 'README.md', 'CLAUDE.md']) scan(f, model[f === 'AGENTS.md' ? 'agents' : f === 'README.md' ? 'readme' : 'claude']);
  return out;
}

/** 审计模型：返回 { fails:[{id,msg}], pass:[{id,msg}] }。纯函数，不读盘。 */
export function audit(model){
  const fails = [], pass = [];
  const check = (id, msg, ok, detail = '') => { (ok ? pass : fails).push({ id, msg, detail }); };

  // S1 AGENTS.md
  {
    const ls = lines(model.agents);
    const body = model.agents == null ? '' : model.agents.replace(/\n+$/, '');
    const n = model.agents == null ? 0 : body.split('\n').length;
    const missing = [];
    if (n > 0) for (const k of ['## 0.', '## 1.', '## 2.', '## 3.', '## 4.', '## 5.', '## 6.']) if (!ls.some(l => l.startsWith(k))) missing.push(k);
    check('S1', `AGENTS.md 存在、≤200 行、§0–§6 齐全（实际 ${n} 行）`, model.agents != null && n >= 40 && n <= 200 && missing.length === 0,
      model.agents == null ? '缺 AGENTS.md' : missing.length ? `缺章节 ${missing.join(' ')}` : n > 200 ? `超 ${n - 200} 行：拆到 docs/ 引用，不许让常驻契约膨胀` : '');
  }
  // S2 CLAUDE.md 薄壳
  {
    const ls = lines(model.claude).filter(l => l.trim() !== '');
    const text = model.claude || '';
    const ok = model.claude != null && ls.length <= 12 && ls.length >= 1 && /@AGENTS\.md|\(AGENTS\.md\)/.test(text) && !/默认不许整读大文件|rg -n/.test(text);
    check('S2', `CLAUDE.md 是薄壳（${ls.length} 行，引用 @AGENTS.md，不承载旧规则正文）`, ok,
      model.claude == null ? '缺 CLAUDE.md' : ls.length > 12 ? `薄壳却有 ${ls.length} 行` : !/@AGENTS\.md|\(AGENTS\.md\)/.test(text) ? '没有引用 AGENTS.md' : ls.length > 12 ? '' : '仍含旧规则正文（整读/rg 等）');
  }
  // S3 STATUS.md
  {
    const st = model.docs && model.docs['STATUS.md'];
    const m = st == null ? null : HEADER_RE.exec(lines(st)[0]);
    check('S3', 'docs/STATUS.md 存在且首行为合法 active 状态头', !!m && m[1] === 'active' && realDate(m[2]),
      st == null ? '缺 docs/STATUS.md' : !m ? `首行不是状态头：「${(lines(st)[0] || '').slice(0, 60)}」` : m[1] !== 'active' ? `status=${m[1]}（STATUS 必须是 active）` : !realDate(m[2]) ? `last-verified 非法日期 ${m[2]}` : '');
  }
  // S4 顶层 docs
  {
    const bad = [];
    for (const [f, text] of Object.entries(model.docs || {})){
      if (f === 'STATUS.md') continue;
      const m = HEADER_RE.exec(lines(text)[0] || '');
      if (!m) bad.push(`${f}：首行缺状态头`);
      else if (m[1] !== 'active') bad.push(`${f}：status=${m[1]}（顶层只能放 active）`);
      else if (!realDate(m[2])) bad.push(`${f}：last-verified 非法日期 ${m[2]}`);
    }
    const handoffs = Object.keys(model.docs || {}).filter(f => /^HANDOFF-.*\.md$/.test(f));
    check('S4', `docs/ 顶层 ${Object.keys(model.docs || {}).length} 篇 .md 首行均为合法 active 状态头，且无 HANDOFF-*.md`, bad.length === 0 && handoffs.length === 0,
      [...bad, ...handoffs.map(h => `${h}：新 HANDOFF 禁令 —— 现状写进 docs/STATUS.md，历史放 docs/archive/`)].slice(0, 8).join('；'));
  }
  // S5 archive
  {
    const names = Object.keys(model.archive || {});
    const bad = [];
    for (const [f, text] of Object.entries(model.archive || {})){
      const m = HEADER_RE.exec(lines(text)[0] || '');
      if (!m) bad.push(`${f}：首行缺状态头`);
      else if (!['archived', 'superseded'].includes(m[1])) bad.push(`${f}：status=${m[1]}（archive 只能是 archived/superseded）`);
      else if (!realDate(m[2])) bad.push(`${f}：last-verified 非法日期 ${m[2]}`);
    }
    check('S5', `docs/archive/ 非空（${names.length} 篇）且首行均为合法 archived/superseded 状态头`, names.length > 0 && bad.length === 0, bad.slice(0, 8).join('；'));
  }
  // S6 数字哨兵
  {
    const hits = numberHits(model);
    const bad = hits.filter(h => h.got !== h.want);
    const inStatus = hits.filter(h => h.file === 'docs/STATUS.md').length;
    const detail = bad.length ? bad.map(h => `${h.file}:${h.line} 「${h.text}」← 真值 ${h.label}=${h.want}`).slice(0, 8).join('；')
                 : inStatus === 0 ? 'docs/STATUS.md 里一处门数口径都没有 —— 0 命中不算通过（防假绿）' : '';
    check('S6', `活文档门数口径与真值一致（命中 ${hits.length} 处；真值：${model.truth.gates} 门 / 快门 ${model.truth.quick} / 探针 ${model.truth.probes} / 模块 ${model.truth.srcs}）`, bad.length === 0 && inStatus > 0, detail);
  }
  // S7 引用完整性
  {
    const links = docLinks(model);
    const bad = links.filter(l => !l.ok);
    check('S7', `活文档里的 docs/….md 路径全部存在（${links.length} 处引用）`, bad.length === 0 && links.length > 0,
      bad.slice(0, 8).map(l => `${l.file}:${l.line} → ${l.target} 不存在（已归档？改指 docs/archive/…）`).join('；'));
  }
  return { fails, pass };
}

/* ── 自检：变异必须报红（否则这道门是假绿）────────────────────────────────── */
function selftest(base){
  const results = [];
  const mustFail = (name, mutate, expectId) => {
    const m = structuredClone({ ...base, docs: { ...base.docs }, archive: { ...base.archive }, exists: new Set(base.exists), truth: base.truth });
    mutate(m);
    const { fails } = audit(m);
    const hit = fails.some(f => f.id === expectId);
    results.push({ name, ok: hit, detail: hit ? '' : `变异未被 S${expectId.slice(1)} 抓到（fails=${fails.map(f => f.id).join(',') || '无'}）` });
  };
  const appendLine = (s, extra) => s + '\n' + extra + '\n';
  mustFail('活文档门数改错', m => { m.docs['SCENE-GUIDE.md'] = appendLine(m.docs['SCENE-GUIDE.md'], `本项目现有 ${m.truth.gates - 1} 道门。`); }, 'S6');
  mustFail('STATUS 去掉状态头', m => { m.docs['STATUS.md'] = m.docs['STATUS.md'].replace(/^<!--.*-->\n/, ''); }, 'S3');
  mustFail('活文档去掉状态头', m => { m.docs['SCENE-GUIDE.md'] = m.docs['SCENE-GUIDE.md'].replace(/^<!--.*-->\n/, ''); }, 'S4');
  mustFail('顶层文档写 archived', m => { m.docs['SCENE-GUIDE.md'] = m.docs['SCENE-GUIDE.md'].replace('status: active', 'status: archived'); }, 'S4');
  mustFail('顶层出现 HANDOFF', m => { m.docs['HANDOFF-2099-01-01.md'] = m.docs['STATUS.md']; }, 'S4');
  mustFail('归档文档写 active', m => { const k = Object.keys(m.archive)[0]; m.archive[k] = m.archive[k].replace('status: archived', 'status: active').replace('status: superseded', 'status: active'); }, 'S5');
  mustFail('归档文档缺状态头', m => { const k = Object.keys(m.archive)[0]; m.archive[k] = m.archive[k].replace(/^<!--.*-->\n/, ''); }, 'S5');
  mustFail('AGENTS.md 超过 200 行', m => { m.agents = m.agents + '\n' + Array.from({ length: 150 }, () => '填充行').join('\n') + '\n'; }, 'S1');
  mustFail('AGENTS.md 缺一节', m => { m.agents = m.agents.replace('## 6.', '## 六、'); }, 'S1');
  mustFail('CLAUDE.md 变胖（薄壳失守）', m => { m.claude = appendLine(m.claude, '## 读代码\n- 默认不许整读大文件，先 rg -n。'); }, 'S2');
  mustFail('快门数改错', m => { const k = Object.keys(m.docs).find(f => f !== 'STATUS.md'); m.docs[k] = appendLine(m.docs[k], `verify:quick 现在是 ${m.truth.quick + 3} 道快门。`); }, 'S6');
  // 防假绿：STATUS 若一条门数口径都不写，S6 必须红（0 命中 ≠ 通过）。只抹正文数字、保留首行状态头，确保是 S6 自己抓到。
  mustFail('STATUS 没有任何数字口径', m => { const [head, ...body] = m.docs['STATUS.md'].split('\n'); m.docs['STATUS.md'] = [head, body.join('\n').replace(/\d+/g, '若干')].join('\n'); }, 'S6');
  mustFail('活文档断链', m => { m.docs['STATUS.md'] = appendLine(m.docs['STATUS.md'], '见 [旧文](docs/NO-SUCH-DOC.md)。'); }, 'S7');
  mustFail('归档后旧路径引用未改', m => { m.exists.delete('docs/archive/' + Object.keys(m.archive)[0]); m.docs['STATUS.md'] = appendLine(m.docs['STATUS.md'], `见 docs/archive/${Object.keys(m.archive)[0]}。`); }, 'S7');
  // 阳性对照：真实模型必须全过
  const real = audit(base);
  results.push({ name: '阳性对照：真实模型全过', ok: real.fails.length === 0, detail: real.fails.map(f => `${f.id} ${f.msg} ${f.detail}`).join('；') });
  return results;
}

/* ── 分支落后自检（--branch，可选）────────────────────────────────────────── */
function branchCheck(){
  const r = spawnSync('git', ['rev-list', '--left-right', '--count', 'HEAD...origin/master'], { cwd: ROOT, encoding: 'utf8' });
  if (r.status !== 0 || !/^\d+\s+\d+$/.test((r.stdout || '').trim())){
    console.log('[docs-sentinel] ⚠ --branch：读不到 origin/master（无远端引用？）—— 先 `git fetch origin`');
    return { ok: true, note: 'no-ref' };
  }
  const [ahead, behind] = r.stdout.trim().split(/\s+/).map(Number);
  const branch = (spawnSync('git', ['rev-parse', '--abbrev-ref', 'HEAD'], { cwd: ROOT, encoding: 'utf8' }).stdout || '').trim();
  console.log(`[docs-sentinel] 分支 ${branch}：领先 origin/master ${ahead} · 落后 ${behind}（仅凭本地引用；开工前须 git fetch origin）`);
  if (behind > 0){
    console.error(`[docs-sentinel] ✗ 分支落后 origin/master ${behind} 个提交 —— 先 rebase/merge 最新远端再开工（AGENTS.md §1）`);
    return { ok: false };
  }
  return { ok: true };
}

/* ── 主流程 ── */
const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain){
  const model = readModel();
  console.log('[docs-sentinel] 文档契约 · 状态头 · 门数口径 · 引用完整性');
  const { fails, pass } = audit(model);
  for (const p of pass) console.log(`  ✓ ${p.id} ${p.msg}`);
  for (const f of fails) console.log(`  ✗ ${f.id} ${f.msg}${f.detail ? `\n      → ${f.detail}` : ''}`);
  const st = selftest(model);
  for (const s of st) console.log(`  ${s.ok ? '✓' : '✗'} 自检·${s.name}${s.detail ? ` → ${s.detail}` : ''}`);
  const stBad = st.filter(s => !s.ok);
  let branchOk = true;
  if (process.argv.includes('--branch')) branchOk = branchCheck().ok;
  const red = fails.length + stBad.length + (branchOk ? 0 : 1);
  console.log(`\n[docs-sentinel] ${red ? 'FAILED' : 'ALL PASS'}（${pass.length + fails.length} 项契约 · ${st.length} 项自检${red ? ` · ${red} 项红` : ''}）`);
  if (red) process.exit(1);
}
