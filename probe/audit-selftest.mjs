// import-audit 的负例自检（2026-10-02 加）：把源码故意改坏，确认 ② 段的"缺 import"判据
// **真的会报红** —— 修既存红门时最怕的就是把门修成永远绿的。
// 用法: node probe/audit-selftest.mjs
//
// 2026-12-09（polish15）两处改写：
//   ① **不再往真 src/ 写坏代码再靠 finally 还原**。旧写法中途被 kill（Ctrl+C / 超时 / 停电）
//      就会把 src/11-loop.js 或 src/11a-walk.js 留在损坏状态，后续每道门都跟着炸，
//      而现象看起来像"门禁坏了"而不是"自检没还原"。现在整棵树复制到系统临时目录，
//      只改副本 —— 对真仓库零写入。
//   ② **接进 `npm run audit`**。它此前从来没被任何门禁调用过，是个孤儿脚本；
//      于是负例 D 失效了一整批都没人知道（写死的签名串跟不上 createWalk 的参数增删）。
//   ③（2026-12-13 复核）**再接进 `verify-all` 的 SUITES**，并去掉文件名的 `_` 前缀。
//      上一轮修的是"第一层孤儿"（没人调 audit）；修完它自己仍是第二层孤儿 ——
//      `npm run verify` 与 CI 都只跑 SUITES 里的门，而本文件不在 SUITES 里。
//      为什么连文件名一起改：`probe/_*.mjs` 在本项目的约定里是"工具/夹具，不入链"
//      （见 _selfcheck-fail.mjs 头注释），留着下划线会让人以为它不该进链。
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

/* 临时副本：只拷 import-audit 真正会读的东西（index.html + src/），不碰 assets / node_modules。
   为什么连 index.html 一起拷：import-audit 会断言它指向 src/main.js 的 module 入口。 */
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'audit-selftest-'));
const copyIn = (rel) => {
  const dst = path.join(TMP, rel);
  fs.mkdirSync(path.dirname(dst), { recursive: true });
  fs.copyFileSync(path.join(ROOT, rel), dst);
};
copyIn('index.html');
for (const f of fs.readdirSync(path.join(ROOT, 'src'))) copyIn(path.join('src', f));

const WORK_11LOOP = path.join(TMP, 'src', '11-loop.js');
const WORK_11N = path.join(TMP, 'src', '11n-boot-warm.js');
const WORK_11K = path.join(TMP, 'src', '11k-frame-stages.js');
const WORK_WALK = path.join(TMP, 'src', '11a-walk.js');
const ORIG = fs.readFileSync(WORK_11N, 'utf8');

/* 跑 audit —— 指向临时副本（IMPORT_AUDIT_ROOT），真仓库全程只读 */
const run = () => spawnSync(process.execPath, [path.join(ROOT, 'probe', 'import-audit.mjs')],
                            { encoding: 'utf8', env: { ...process.env, IMPORT_AUDIT_ROOT: TMP } });
/* 改副本 → 跑 → 还原副本（只影响临时目录，出错也无所谓） */
const mutateAndRun = (file, from, to) => {
  const orig = fs.readFileSync(file, 'utf8');
  const broken = typeof from === 'string' ? orig.replace(from, to) : orig.replace(from, to);
  if (broken === orig) return null;          // 片段没找到
  fs.writeFileSync(file, broken);
  try { return run(); } finally { fs.writeFileSync(file, orig); }
};
/* 同一条负例但按正则替换（签名会随源码漂移时用） */
const mutateAndRunRe = (file, re, to) => {
  const orig = fs.readFileSync(file, 'utf8');
  const m = orig.match(re);
  if (!m) return null;
  fs.writeFileSync(file, orig.replace(m[0], to));
  try { return run(); } finally { fs.writeFileSync(file, orig); }
};

let ok = true;
try {
  /* ① 正例（当前代码）：必须 PASS */
  const r1 = run();
  ok &= r1.status === 0;
  console.log((r1.status === 0 ? '✓' : '✗') + ' 当前代码 import-audit 应 PASS —— '
               + (r1.status === 0 ? 'PASS' : 'FAIL:\n' + r1.stdout + r1.stderr));

  /* ② 负例 A：把别名改回原名 ⇒ 运行期 11-loop 里 preloadAggregate/preloadDescribe 未定义。
        audit 的 ④ 段（不得引用内联专有名）抓不到这种"本模块内"的名字，② 段按导出名比对
        也抓不到 ⇒ 这是**已知盲区**，不是本门的职责（真炸会由 smoke/pageerror 兜住）。
        所以负例 A 期望仍是 PASS —— 但要打印出来让人知道这个盲区存在。 */
  /* 批一百零四：11-loop 的 preload 导入别名清理后不再含 preloadAggregate（改用 preloadDescribe 的别名做负例A；判据不变） */
  const r2 = mutateAndRun(WORK_11N,
    'describe as preloadDescribe', 'describe');
  if (r2 === null){ console.error('✗ 负例A：没找到目标 import 片段（代码已变？）'); ok = false; }
  else console.log((r2.status === 0 ? '·' : '✗') + ' 负例A（别名改回原名，运行期会炸）audit 仍 PASS —— 已知盲区，由 smoke/pageerror 兜底，不属本门');

  /* ③ 负例 B：真缺 import —— 删掉一个真的被用到的导入名，② 段必须报红。 */
  const r3 = mutateAndRun(WORK_11N,
    'import { describe as preloadDescribe, enterBasic as preloadEnterBasic, preloadPhase, slowNotice }', 'import { describe as preloadDescribe, enterBasic as preloadEnterBasic, slowNotice }');
  if (r3 === null){ console.error('✗ 负例B：没找到 preloadPhase 片段'); ok = false; }
  else {
    const caught = r3.status !== 0 && /preloadPhase/.test(r3.stdout + r3.stderr);
    ok &= caught;
    console.log((caught ? '✓' : '✗') + ' 负例B（删掉真被使用的 import 名）必须报红 —— '
                 + (caught ? '报红 ✓ 有牙' : '没报红 ⇒ 门是假的！\n' + (r3.stdout + r3.stderr).slice(0, 400)));
  }

  /* ④ 负例 C（2026-10-05 加，对应新增的 ⑤ 段）：import 一个**对面没导出**的名字。
     这是"整页白屏"那一类：ESM 解析 import 就失败 ⇒ 模块图加载不起来、页面永远停在加载页，
     而 npm run check / ①②③④ 全都看不见。实测拆灯会时踩到（applyFestivalTo 忘 export）。 */
  const r4 = mutateAndRun(WORK_11K,
    'import { ENV, REEL, tickLinger, tickLightning,',
    'import { ENV, REEL, tickLinger, tickLightning, bogusNameForSelftest,');
  if (r4 === null){ console.error('✗ 负例C：没找到 tickLightning 片段（代码已变？）'); ok = false; }
  else {
    const caught2 = r4.status !== 0 && /bogusNameForSelftest/.test(r4.stdout + r4.stderr);
    ok &= caught2;
    console.log((caught2 ? '✓' : '✗') + ' 负例C（import 了对面没导出的名字）必须报红 —— '
                 + (caught2 ? '报红 ✓ 有牙' : '没报红 ⇒ ⑤ 段是假的！\n' + (r4.stdout + r4.stderr).slice(0, 400)));
  }

  /* ④′ 负例 D（2026-11-21 加，对应 destructureParamsCovered 豁免）：
     把 11a-walk 的解构签名换成裸形参 —— 引用不再被任何"声明块"罩住，
     豁免必须失效、② 段必须报红。否则那条新豁免是恒真的假门。
     ⚠️ 2026-12-09（polish15）修：原先硬编码整条签名串，而签名后来又加了
     `escapeFirst = null, lifecycle = LIFECYCLE.on` 两个默认参数 ⇒ 匹配不上 ⇒ 这条自检
     **静默失效了一整批**（只打印「没找到签名片段」，负例从此没跑过）。
     现在按正则从源码现取签名：签名再增删参数，这里自动跟着走。 */
  /* `[^}]*` 不跨过第一个 `}` ⇒ 拿到的正是解构体；解构体里若将来出现对象字面量默认值
     （含 `}`）会匹配失败 —— 那时下面的分支会明确报红，不会静默放过。 */
  const r5 = mutateAndRunRe(WORK_WALK,
    /export function createWalk\(\{[^}]*\}\)\s*\{/,
    /* 只声明前三个名字，其余（canvas/groundHeight/insidePond/stop …）保持悬空 ⇒ ② 段必须报红。
       为什么不全声明：全声明就没有悬空引用了，等于把负例做成恒不红。 */
    'export function createWalk(opts) { const camera = opts.camera, controls = opts.controls, world = opts.world;');
  if (r5 === null){
    console.error('✗ 负例D：取不到 createWalk 的解构签名（源码结构又变了）—— 这条自检必须能跑，不能静默跳过');
    ok = false;
  } else {
    /* 只要 11a-walk 被报「用到 X 但没 import」就算抓住 —— 不断言具体是哪个名字：
       哪些名字悬空取决于"只声明前三个"，上游改了签名里参数的顺序就会换一批。
       断言死名字会让这条自检跟着源码漂移（上一版就是这么失效的）。 */
    const caught5 = r5.status !== 0 && /11a-walk\.js 用到 \w+（[^）]*）但没 import/.test(r5.stdout + r5.stderr);
    ok &= caught5;
    console.log((caught5 ? '✓' : '✗') + ' 负例D（解构签名改裸名，引用悬空）必须报红 —— '
                 + (caught5 ? '报红 ✓ 有牙' : '没报红 ⇒ 解构豁免是假的！\n' + (r5.stdout + r5.stderr).slice(0, 400)));
  }
} finally {
  /* 临时副本用完就删；删不掉也不影响（系统临时目录） */
  try { fs.rmSync(TMP, { recursive: true, force: true }); } catch { /* Windows 上偶发占用，忽略 */ }
}
process.exit(ok ? 0 : 1);
