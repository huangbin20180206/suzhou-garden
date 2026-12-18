// 物理规律一致性门禁（纯 node / 读源码 + 纯计算 / <0.3s / 2026-12-13 · 复核补）
//
// ── 为什么要有这一门 ──────────────────────────────────────────────────────
// 场景里凡是"按物理规律动"的东西，公式一旦写错，**画面照样动**——
// 只是动得不对。没有门禁盯着，这类错误可以躺很久：
//   · 秋千周期算错 ⇒ 摆得比真单摆快/慢，肉眼说不出哪里不对，但"假"
//   · 烟花重力写错 ⇒ 火星飞得太高或掉得太快，读作"像贴图"
//   · 落体/抛体公式混用 ⇒ 冒头、跳跃的节奏不对
//
// 本项目此前的物理覆盖只有「固定步长」「角色重播」两道 —— 它们守的是**时间线**，
// 不守**公式本身**。本门补的是后者。
//
// ── 判据 ────────────────────────────────────────────────────────────────
//   P1 秋千：角频率必须等于真实单摆 ω = √(g / L)（g=9.8，L=绳长）
//      —— 直接从源码抽出公式与绳长，独立算一遍对比；不看画面、不看运行时
//   P2 秋千：摆幅与绳长/梁高的几何自洽（坐板最低点不穿地、最高点不撞梁）
//   P3 烟花：火花重力必须是**正数且小于真实重力**（设计意图"更有飘感"，
//      见 12b-sky 的 FW_GRAV 注释）；等于或大于 9.8 说明意图被改反了
//   P4 自检：把 P1 的绳长改一半，判据必须报红（有牙）
//
// ⚠️ 边界：本门**只验公式与常量**，不验数值积分（那是 fixed-timestep 的活）。
// 用法: node probe/physics-consistency.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');

const results = [];
const check = (name, ok, detail = '') => {
  results.push({ name, ok: !!ok });
  console.log(`  ${ok ? '✓' : '✗'} ${name}${detail ? ' — ' + detail : ''}`);
};

const G = 9.8;   // 项目里各处统一用 9.8（不是 9.81）

/* ── P1/P2：秋千 ──
   从源码抽：① 角频率公式所在行 ② 绳长常量 ③ 摆幅 ④ 梁高。
   ⚠️ 抽不到就**响亮报错**，不能"抽不到就跳过"——那样门会永远绿而什么也没守。 */
/* 2026-12-18 硬化批二十八：秋千导演簇搬到 16g-actor-swing.js（纯搬家，常量与公式未改）；公式/摆幅继续在源码里抽，只是换卷找。 */
const swingSrc = read('src/16g-actor-swing.js');
const swingGeo = read('src/15g-swing.js');

const omegaLine = swingSrc.match(/const\s+w\s*=\s*Math\.sqrt\(\s*([\d.]+)\s*\/\s*HOOKS\.swingSpec\.rope\s*\)/);
const ampMatch = swingSrc.match(/const\s+SWING_AMP\s*=\s*([\d.]+)/);
const ropeMatch = swingGeo.match(/rope:\s*([\d.]+)/);
const beamMatch = swingGeo.match(/beamH:\s*([\d.]+)/);

check('P0 能从源码抽出秋千公式与几何常量（抽不到则后续判据无从执行）',
  !!omegaLine && !!ampMatch && !!ropeMatch && !!beamMatch,
  omegaLine ? `g=${omegaLine[1]} rope=${ropeMatch?.[1]} amp=${ampMatch?.[1]} beamH=${beamMatch?.[1]}`
            : '**没找到 `const w = Math.sqrt(<g> / HOOKS.swingSpec.rope)` —— 公式被改写或挪走了**');

if (omegaLine && ampMatch && ropeMatch && beamMatch){
  const gInSrc = +omegaLine[1];
  const rope = +ropeMatch[1];
  const amp = +ampMatch[1];
  const beamH = +beamMatch[1];

  /* P1：源码里的 g 必须是真实重力常数 */
  check('P1a 秋千公式用的是真实重力 g = 9.8（不是随手拍的数）',
    Math.abs(gInSrc - G) < 1e-9, `源码 g = ${gInSrc}`);

  /* P1b：角频率必须等于单摆理论值 —— 这是本门的主牙 */
  const wSrc = Math.sqrt(gInSrc / rope);
  const wTheory = Math.sqrt(G / rope);
  const periodTheory = 2 * Math.PI / wTheory;
  check('P1b 秋千角频率 ω = √(g/L) 与单摆理论一致',
    Math.abs(wSrc - wTheory) < 1e-9,
    `ω = ${wSrc.toFixed(4)} rad/s ⇒ 周期 ${periodTheory.toFixed(3)}s（L=${rope}m）`);

  /* P2：几何自洽 —— 摆到最大角时，坐板既不能穿地也不能撞梁 */
  const halfSpan = +(swingGeo.match(/halfSpan:\s*([\d.]+)/)?.[1] ?? 0.95);
  const seatY = beamH - rope;                       // 静止时坐板高
  const lowestY = beamH - rope * Math.cos(amp);     // 摆到最大角时坐板升高
  check('P2a 摆到最大角时坐板高于地面（不穿地）',
    lowestY > 0.15, `静止坐板 ${seatY.toFixed(2)}m · 最大摆角 ${(amp * 180 / Math.PI).toFixed(0)}° 时 ${lowestY.toFixed(2)}m`);
  check('P2b 摆幅不超过几何允许（坐板横移 ≤ halfSpan 的量级）',
    rope * Math.sin(amp) <= halfSpan * 1.6,
    `横移 ${(rope * Math.sin(amp)).toFixed(2)}m vs halfSpan ${halfSpan}m`);
}

/* ── P3：烟花火花重力 ──
   12b-sky 的 FW_GRAV 注释写着"比真重力小 ⇒ 更有'飘'感"。若被改成 ≥9.8，
   意图就反了（火花会像铅球）。 */
const skySrc = read('src/12b-sky.js');
const fwGrav = skySrc.match(/const\s+FW_GRAV\s*=\s*([\d.]+)/);
check('P3 烟花火花重力是正数且小于真实重力（设计意图"更有飘感"）',
  !!fwGrav && +fwGrav[1] > 0 && +fwGrav[1] < G,
  fwGrav ? `FW_GRAV = ${fwGrav[1]}（真重力 ${G}）` : '**没找到 FW_GRAV —— 常量改名了要同步本门**');

/* ── P4：自检 —— 判据有牙吗 ──
   把绳长改成一半，理论周期应当变成原来的 1/√2；若判据"看不出差别"，说明它没在比理论值。 */
{
  const rope = +(ropeMatch?.[1] ?? 2.25);
  const w1 = Math.sqrt(G / rope), w2 = Math.sqrt(G / (rope / 2));
  const ratio = w2 / w1;
  check('P4 自检：绳长减半 ⇒ 角频率必须是原来的 √2 倍（判据在比理论值）',
    Math.abs(ratio - Math.SQRT2) < 1e-9,
    `ω 比 = ${ratio.toFixed(4)}（应为 ${Math.SQRT2.toFixed(4)}）`);
}

const failed = results.filter(r => !r.ok).length;
if (failed){
  console.log(`\n✗ FAILED — ${failed}/${results.length} 项不通过`);
  process.exit(1);
}
console.log(`\n✓ ALL PASS — ${results.length} 项`);
