// 06o-peach-tree.js — 桃树骨架 makePeachTree（梅/桂借用）+ 挂灯/花苞/凋花实例清单、桃果材质与阶段开关；2026-12-18 硬化批二十一自 06l-orchard.js
// 2026-12-24 批一百：`makePeachTree` 保留公开入口、坐标种子与主干；其余连续阶段拆入 `06o-peach-builders.js`，以同一状态对象顺序调用。三个实例数组仍由本模块持有并原地追加；helper 只依赖叶子模块，不反向 import 本模块，保持单向无环。
import { THREE } from '../vendor.js';
import { mulberry32 } from './00-config.js';
import { tubeRadiusRamp } from './06k-willow.js';
import { MAT } from './01-materials.js';
import { mesh } from './03-factory.js';
import { buildRootsStage, buildBranchStages, buildCanopyStages, buildFlowerStages, buildFruitStages } from './06o-peach-builders.js';
export const treeLanternInsts = [];
/* 梅树的花苞网格（2026-10-08）：与花分开一份几何/材质，门禁按 `plumBuds` 名字或这份清单找得到
   （项目惯例：新加的网格要能**显式**被探针拿到，别让它去 traverse 猜）。 */
export const budMeshes = [];
/* 凋谢花的网格清单（2026-10-08）：与花苞同理，显式暴露给探针/门禁（别让它去 traverse 猜）。 */
export const witheredMeshes = [];
/* 材质：MeshBasic + toneMapped:false —— 自发光色直接进 bloom，不吃光照也不被色调映射压暗。 */
const FEST_LOOK_LEGACY = (() => { try { return /[?&]festlook=legacy(?:&|#|$)/.test(location.search); } catch { return false; } })();
export const TREE_LANTERN_MAT = new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false,
                                                            vertexColors: !FEST_LOOK_LEGACY,
                                                            transparent: true, opacity: 0.95,
                                                            depthWrite: false });
export const MATB = { treeLantern: TREE_LANTERN_MAT };
export const FRUIT_STAGE_ON = (() => { try { return !/[?&]fruitstage=0\b/.test(location.search); } catch { return true; } })();

/* ⚠️ `baseY`（2026-09-23 新增 · 老黄第三轮指认）：南岸那株实测树脚四周的可见表面在
   y = 0.40~1.03（太湖石串 + 埋脚鼓包围成一只"碗"），而树基固定在 y=0、主干只到 1.87m
   ⇒ **主干下半截连同分叉点一起埋进这圈隆起**，露出来的只剩主枝中上段。老黄看得准：
   "它的根和枝都是石头或者草皮中长出来的，而不是一个主枝干，再分支的正常形态。"
   对策：把整树抬到隆起之上（baseY），并让主干**向下加长**穿进土里（见 trunkCurve 第一点），
   免得抬起来之后树底悬空。根盘跟着树走 —— 树长在丘顶，根颈就在丘顶，这是自然的。 */
export function makePeachTree(x, z, scale = 1, baseY = 0, opts = {}){
  const g = new THREE.Group();
  g.position.set(x, baseY, z);
  g.scale.setScalar(scale);
  /* ⚠️ 本树自带随机流（种子由坐标决定）：园子的全局 rnd/rr 是**一条**可复现流，
     但桃树建在 deferBoot 的延迟任务里 —— 异步资产回调/别的延迟任务先后耗尽它的抽样数，
     树的形状就会随加载时序漂移。实测：同一份代码连开两次，主干高 2.77m vs 2.92m、
     叶包围盒也不同（见 outputs/_diag/_peach-determinism.mjs）—— 于是所有"改前改后"的数字
     都夹着一层"换了一棵树"的噪声。自带流之后，树的形状与加载时序彻底解耦。
     ⚠️ 声明必须在第一次抽样（H）之前 —— 否则 TDZ 直接抛错。 */
  const R2 = mulberry32((Math.round(x * 1000) * 73856093) ^ (Math.round(z * 1000) * 19349663)
                        ^ (Math.round(scale * 1000) * 83492791));
  const rr2 = (a, b) => a + R2() * (b - a);
  const i2 = (n) => (R2() * n) | 0;
  const H = 4.2 * rr2(0.92, 1.08) * (opts.heightMul || 1);   // 桃较柳矮：观花小乔木（梅传 heightMul 更高）
  /* ⚠️ 主干半径 0.150 → 0.100（2026-09-22 二轮重建）：老黄实拍样张里主干是一根 ~0.44m 粗的
     光杆，4m 高的桃树不该有这么粗的干（真实桃干径 0.12~0.20m）。根盘同步收小。 */
  const trunkR = 0.100 * rr2(0.94, 1.08);
  /* 冠心/冠半径：冠幅必须与**叶量预算**匹配 —— 4000 片 0.26m 的叶摊在 3.5m 宽的冠上只剩
     一层稀晕（实测 77% 的叶挤在半径 1m 内，冠外圈只摊到 23%，从外面看穿得透）。
     收到 0.34H（冠幅 ≈2.9m）后同样的叶量密度提高 ~1.5 倍。 */
  const canopyC = new THREE.Vector3(0, H * 0.64, 0);     // 冠心
  const R = H * 0.34 * (opts.canopyMul || 1);            // 冠半径（梅传 canopyMul 展得更开）
  const _m = new THREE.Matrix4(), _p = new THREE.Vector3(),
        _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(),
        _s = new THREE.Vector3(), _e = new THREE.Euler(),
        _up = new THREE.Vector3(0, 1, 0), _ax = new THREE.Vector3(),
        _basis = new THREE.Matrix4(), _bx = new THREE.Vector3(),   // 叶面定向用（见叶块）
        _p2 = new THREE.Vector3(), _p3 = new THREE.Vector3(),
        _p4 = new THREE.Vector3(), _p5 = new THREE.Vector3();        // 簇生/贴枝面定向用（花：环向+径向）

  /* 主干：地面 → **低分叉点（0.48H）**，基部根盘隆起、向上渐细。
     ⚠️ 分叉点 0.66H → 0.48H（二轮重建）：桃的招牌是**低分叉的杯状骨架** ——
     主枝从 0.7~1.6m 就斜向外张成三四个大主枝，而旧版主干光杆一直顶到 2.8m 才分枝，
     远看就是"一根旗杆顶上插了几根枝"。
     半径剖面 r(t) = trunkR × (1 − 0.40t) × (1 + 0.38(1−t)^6)：
       t=0 → 1.38r（≈0.14，根盘）→ 中段 ≈1.0r → t=1 → 0.60r（≈0.06）—— 圆管且确实在收细。 */
  const trunkCurve = new THREE.CatmullRomCurve3([
    /* ⚠️⚠️ 2026-10-06 修「腊梅主干悬空」（老黄截图1：树干整根停在雪面上方、底端与雪面有空隙）：
       这一行原来是 `-0.06 - baseY` —— 它假定 baseY ≥ 0（桃树两株正是 0 与 0.45，向下加长
       以穿过隆起的土石层）。而梅是**按负地表**落地的（腊梅 baseY = −0.40），负号一进公式就翻向：
       −0.06 −(−0.40) = **+0.34** ⇒ 主干底端被抬到组原点**上方** 0.34m，而组本身坐在 −0.40
       ⇒ 树底离地约 0.34m，整根悬空（截图里"停在雪面上"就是这么来的）。
       ⇒ 改成 `-0.06 - Math.max(0, baseY)`：baseY ≥ 0 时逐字不变（桃树不受影响），
       baseY < 0 时不再加长（组已经落在地表上，底端自然埋进土里）。 */
    new THREE.Vector3(0, -0.06 - Math.max(0, baseY), 0),
    new THREE.Vector3(rr2(-0.05,0.05), H*0.18, rr2(-0.05,0.05)),
    new THREE.Vector3(rr2(-0.04,0.04), H*0.34, rr2(-0.04,0.04)),
    new THREE.Vector3(rr2(-0.03,0.03), H*0.48, rr2(-0.03,0.03)),
  ]);
  const TR_SEG = 16, TR_RAD = 10;
  const trunkGeo = tubeRadiusRamp(
    new THREE.TubeGeometry(trunkCurve, TR_SEG, 1, TR_RAD, false), trunkCurve, TR_SEG, TR_RAD,
    t => trunkR * (1 - 0.40 * t) * (1 + 0.38 * Math.pow(1 - t, 6)),
    { caps: 'both' });    // 端盖：修"鸟瞰主干 = 半圆环薄片"（无盖时俯视看进管心+背剔只剩半圈）
  /* ⚠️ 主干**不进 mergeStatics**（userData.noMerge）：它是这个园子里唯一会"静默塌成刀片"
     的构件 —— 手工锥化那版让主干上半段整圈塌掉，而 30 道门禁没有一道看得见：合并进世界材质桶
     之后连名字都没了，按名字根本量不到它。留它单飞换来"逐圈量半径"的能力，
     代价是 2 个 draw call / 640 tri（两株）。
     注意：枝与小枝仍然合并（它们同材质同变换，并进世界桶省 draw call，且不易静默变形）。 */
  /* ⚠️ 干系材质统一走 trunkMat（2026-10-09 · 老黄"主枝条也光滑像不锈钢"）：
     旧版只有主干用 opts.trunkMat，主枝/小枝/根颈/斜根全是写死的 MAT.trunk（桃的浅棕、
     无纹理）—— 梅传了 plumTrunk（深灰褐 + 树皮 bump）也只有主干生效，主枝照旧光滑浅色。
     ⇒ 定义一次 trunkMat，五处全用（桃不传 ⇒ 仍是 MAT.trunk，逐字不变）。 */
  const trunkMat = opts.trunkMat || MAT.trunk;
  const trunkMesh = mesh(trunkGeo, trunkMat, { name:'peachTrunk', cast:true });
  trunkMesh.userData.noMerge = true;
  g.add(trunkMesh);

  const c = { g, opts, x, z, baseY, H, trunkR, trunkMat, R, canopyC, _m, _p, _q, _q2, _s, _e, _up, _ax, _basis, _bx, _p2, _p3, _p4, _p5, rr2, i2, R2, lanternInstances: treeLanternInsts, budInstances: budMeshes, witheredInstances: witheredMeshes, lanternMaterial: MATB.treeLantern, FRUIT_STAGE_ON };
  buildRootsStage(c);
  buildBranchStages(c);
  buildCanopyStages(c);
  buildFlowerStages(c);
  buildFruitStages(c);
  g.userData.peachTree = true;
  return g;
}
