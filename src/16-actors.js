// 16-actors: 把 AI 生成的半写实人物接进场景（2026-10-21 · P1 / 2026-10-22 · P2 步态）
//
// 设计取舍（与 15-stable 的马同一套）：
//   · 每个实例**单独 parse 一份 GLB**，不用 clone —— clone 会共享 Skeleton，
//     多个人物会共用一套骨（vendor 里也没有 SkeletonUtils）。
//   · 加载成功才隐藏程序化替身；失败/离线时替身照常站着，场景不空。
//   · 不烘焙动画：走路由程序化步态驱动（同 08b 的 driveWalkers 一套口径 —— 0.42m/步），
//     骨骼只写四元数、root 只写 position.y / rotation.y。
//   · 动作只写骨骼四元数（以绑定姿态为基准），不改 mesh / 不改材质贴图。
//
// ── 裙摆（P2 更正 2026-10-22）─────────────────────────────────────────────────
// P1 的注释写着"裙摆权重挂在腿上，走动会撕，等补裙骨"。实测（outputs/_diag/
// actor-stride.mjs：大腿 ±0.38rad + 小腿 −0.18rad，两位人物前/侧各一张）**没有撕**：
// 长袍/长裙是锥面，跟着大腿摆、下摆随脚露出鞋面，读数正常。所以走路不必等裙骨；
// 幅度按 GAIT.amp=0.27 收着用（≈15.5°），比测试的 0.38 更保守。
// 真正需要裙骨的是**极大幅度**（抬腿/坐/跪），那些动作继续押后。

import { THREE } from '../vendor.js';
import { scene, renderer, camera } from './02-scene.js';
import { groundHeight } from './05-water.js';
import { markCasterBoxDirty } from './09-lights.js';
import { PROP_SPOTS, SEAT_SPOTS } from './14-props.js';
import { STABLE_ROAD_PTS, stableTravel, travelCarriagePlace, travelCarriagePark,
         travelCarriageVisible, travelCarriageTied,
         horseLifeDebug, holdHorse } from './15-stable.js';
/* ⚠️ WALK_ROUTE（08d-tour）与 ENV（12-env）**不能静态 import**（2026-10-24 审核）：
   那两条各多出一个环 —— 16-actors → 12-env → 08-assemble → 16-actors，
   以及 16-actors → 08d-tour → 12-env → 08-assemble → 16-actors。
   现在没炸只因为两处都只在函数体里读；谁把读操作挪到顶层就是启动白屏（TDZ）。
   一律走 00-config 的延迟绑定：ENV 由 12-env 发布进 ENV_REF.env，
   WALK_ROUTE 由 08d-tour 发布进 HOOKS.walkRoute。 */
import { HOOKS, ENV_REF, LADY_SCHEDULE } from './00-config.js';
import { createGLTFLoaderWithDecoders } from './06e-assets.js';
import { markArtLicense } from './art-license.js';
import { sunTimes } from './12h-solar.js';
import { TEA_ARM, TEA_CUP_FWD, ease01, _cupV, makeTeaCup, BRUSH, _brV, _brQ2, makeBrush, SCROLL, _scL, _scX, _scF, _scQ, makeScroll, HAY_ARM, _hyE, _hyQ2, _hyY, makeHayHandful, _brE, _brQ, _brZ, _scR, _scC, _scY, _scZ, _scM, _scQ2, _hyF, _hyQ, makeWaterBucket, preshapeActor, makeDefShaper, preshape, fidgetPick, fidgetEnv, fidgetKindsFor } from './16a-actor-props.js';
/* 2026-12-17 硬化：IK/姿态簇搬到 16c-actor-ik.js（纯搬家）。跨模块写入只走 setArmCtx；_poseQ/_SB/setS/armBase*Of/handBaseOf 直接读。 */
import { _poseQ, _SB, setS, setSetA, setArmCtx, armBaseXOf, armBaseZOf, handBaseOf, hallArmIK, fingerReset } from './16c-actor-ik.js';
/* 2026-12-17 硬化批二：材质 / 服色 / 地面采样 / 落位收尾搬到 16d-actor-finish.js（纯搬家，函数体逐字节未改）。 */
import { hideProcedural, getActorBlobMat, getLegWrapMat, GLB_SILK_ON, GLB_SILK_SKIP, silkifyGlbMaterial, addGlbSilkMask, dyeMaterial, liveryMaterial, markLiverySkin, makeGroomBelt, updateGroomBelt, tintMaterial, addMadamFinery, settleActor, sampleFloor, sampleFloorNear, repairLaborerSkin, ARM_DOWN, RELAXED_ARM, SIT_ARM, TEA_SIT_ARM } from './16d-actor-finish.js';
/* 2026-12-17 硬化批三：人物定义表 DEFS_RAW 与它的路线常量搬到 16e-actor-defs.js（纯搬家，逐行未改）。WALK_K / HOST_GREET_PTS 仍在本文件多处使用，只读导入。 */
import { WALK_K, HOST_GREET_PTS, DEFS_RAW } from './16e-actor-defs.js';

const ACTORS = [];
let _built = false;
let _t = 0;
let _envRefWarned = false;      // ENV_REF.env 缺失只喊一次（否则每帧刷屏）
/* 右手自然垂放时补半圈：绑定姿势的右手掌朝外（2026-10-29 老黄侧面截图），
   左手的 −90° 基准是对的，只翻右手。只在"没有端茶/抚琴/下棋/刷马/驾车"时生效，
   不碰那些已经反解过手位的动作。 */
const _palmFixR = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI);

/* ── 帧内零分配（2026-11-24 · 第 5 批 · 执行效率）──────────────────────────────
   advance() 每帧对**每个演员**都走一遍姿态层。原写法每个演员每帧新建 set / armBaseX / handBase
   等闭包、`['Left','Right']` 数组字面量、`sd + 'IndexProximal'` 这种拼接字符串（每次拼都是新串）、
   handBase 返回的新数组 —— 纯 node 取证（outputs/_diag/alloc-scan-2026-11-24.mjs，产品默认一场）
   advance 自身约 60KB/帧，触发频繁的新生代 GC（真机上就是帧时间里的毛刺）。
   这里把它们换成模块级只读表 + 复用的临时量；数学与写入顺序一字不改（重播基线逐帧一致为证）。
   ⚠️ 重入：这些临时量只在 advance() 的单个演员迭代里用，迭代内不会再进 advance()；
      _setA / _arm* 每轮迭代开头重设，不能在迭代之外读。 */
const SIDES = ['Left', 'Right'];
const _BN = (() => {          // _BN.Left.IndexProximal === 'LeftIndexProximal'（与原拼接逐字相同）
  const parts = ['UpperArm', 'LowerArm', 'Hand', 'IndexProximal', 'IndexIntermediate', 'MiddleProximal',
                 'MiddleIntermediate', 'ThumbProximal', 'ThumbIntermediate', 'ThumbDistal'];
  const o = {};
  for (const sd of SIDES){ o[sd] = {}; for (const n of parts) o[sd][n] = sd + n; }
  return o;
})();
const LEG_SCALE_BONES = ['LeftLowerLeg', 'RightLowerLeg', 'LeftFoot', 'RightFoot', 'LeftToes', 'RightToes'];
/* 挥手时手掌摊开的七个指节：[骨名（已带 Right 前缀）, 起, 止] */
const WAVE_FINGERS = [['IndexProximal', 0.45, 0.10], ['MiddleProximal', 0.45, 0.10],
                      ['IndexIntermediate', 0.32, 0.05], ['MiddleIntermediate', 0.32, 0.05],
                      ['ThumbProximal', -0.32, -0.10], ['ThumbIntermediate', -0.26, -0.08],
                      ['ThumbDistal', -0.14, -0.05]].map(([n, from, to]) => ['Right' + n, from, to]);

/* ── 步态常数（口径对齐 08d 的 WALK_STRIDE=0.42 / WALK_BOB=0.028）────────────
   相位的推进按**走过的距离**算，不按时间：站下/转身/上坡都不会出现"脚在原地划"。
   步长 0.42m 时，一条腿一个完整周期 = 两步 = 0.84m ⇒ p = 距离/0.42 × π。 */
/* ⚠️⚠️ 2026-12-10 老黄："主、客人走路姿势别扭"。逐帧取骨（outputs/_diag/detail-probe-2026-12-10.mjs，
   pair/enter 段 1400 帧）+ 膝关节符号实测（seat-edge 脚本 exp：child1/lady 小腿 x +0.6 ⇒ 脚往**后**
   0.14~0.20m、往上 ⇒ **正号 = 正常屈膝**，与 KNEEL/SIT 的口径一致），查出步态三处一起反了：
     ① 屈膝符号反：GAIT.knee 取负号 = 膝盖**反关节**往前折（像鸟腿）；
     ② 屈膝相位反：L 腿用 max(0, cos p) —— 大腿 x = amp·sin p、正号朝后 ⇒ cos p>0 是大腿往后蹬的
        **支撑期**。结果：支撑腿反折、摆动腿却伸得笔直，摆动脚在中途最低（实测摆动中点脚踝 0.067，
        比支撑中点 0.086 还低 ⇒ 擦地/入地）；
     ③ 重心起伏反：−bob·cos2p 在两腿**张开**时最高、并拢时最低（实测髋高 0.959 / 0.917），
        真人恰好相反 ⇒ 每步双脚一起离地 4cm，读作"一蹦一蹦"。
   修法：摆动期正号屈膝（GAIT.knee 0.50）；起伏改按腿长几何 −hipH·(1−cos amp)·sin²p（支撑脚全程
   贴地）；踝按屈膝量反补一半（摆动脚不垂脚尖）。步幅 0.42 → 0.48（客人 0.34 → 0.44）：1.95 倍速下
   原步幅是每秒 2.4~3 步的小碎步，与"脚跑在身体前面"那条旧注释的真因其实是 ①②。
   ⚠️ 2026-10-28 那条"后勾 0.40 把胫骨送到髋后、戳出袍面"是在**反关节**下量的，不再适用；
      新屈膝 0.50 只在摆动期、且大腿此时在身前 ⇒ 脚踝离髋后最多 ~0.12m，在袍摆半径之内。 */
const STEP_LEN = 0.48;
const GAIT = {
  amp: 0.27,        // 大腿前后摆（≈15.5°；测试到 0.38 裙面仍干净，留余量）
  /* ⚠️ 2026-10-28 屈膝 0.40 → 0.32：后勾把胫骨/鞋送到髋后约 0.25m，正好压在袍摆
     （半径 0.25~0.28）上 ⇒ 后腿从袍面**正面**戳出来（老黄："主人走路时脚和长袍有穿模"）。
     收小后勾 + 走路时裙摆半径放大（radE 的 0.22 那一项），两者一起给脚让位。 */
  /* 大腿前送偏置（2026-12-10）：改正符号后实测支撑脚落点前 +0.14 / 后 −0.33（脚"拖在身后"），
     两腿同加 −0.10rad（往前）把摆动中心挪回髋下。 */
  lead: 0.10,
  knee: 0.50,       // 摆动期屈膝（**正号** = 正常屈膝，2026-12-10 实测改正；旧 −0.32 是反关节）
  foot: 0.12,       // 踝：跟落/趾离的小幅补偿
  bob: 0.022,       // 重心起伏（比散步者 0.028 小一号 —— 人物脚是真的在动）
  hipYaw: 0.055,    // 骨盆扭转
  hipRoll: 0.030,   // 骨盆侧倾（支撑腿一侧高一侧低）
  chestYaw: 0.045,  // 上身反向扭转
  turn: 2.1,        // 原地转身角速度 rad/s（比散步者 4.0 慢：真人不甩头）
};
const TURN_GATE = 0.55;   // 朝向偏差超过这个就"站住转身"，不再平移

/* ── 跪坐（P2 坐姿）参数：与 research/characters/README.md §12.2 的出图一致 ─────────
   drop  = 髋部骨骼下沉量（**不动 holder**，动 Hips 骨：holder 原点在地面，移它整只人下沉）；
   knee  = 小腿屈曲（这套架子**正号才是往后折**，负号会往前折成"脚朝天"）；
   lift  = 前襟绕世界横轴抬起（负号 = 往前翻；实测 Skirt0a 局部 X 负 = 前翻）；
   skirtLen/Rad = 裙骨沿骨长压缩、径向撑开（下摆铺地）。 */
const KNEEL = {
  drop: 0.46, thigh: 0.06, knee: 1.62, foot: -1.30, footScale: 0.04,
  spine: 0.03, skirtLen: 0.55, skirtRad: 1.45, lift: 1.15, kneeSwap: 0.96,
};

/* ── 坐凳（P2 第二件坐姿：石桌对弈）──────────────────────────────────────────
   与跪坐是两套参数，不是"跪坐的半个"：跪坐是小腿折到身下（髋贴地 0.46），
   坐凳是大腿抬平、小腿垂下来（髋在凳面 0.452 之上）。两者共用同一批裙骨通道。
   实测基数（actor-go-measure.mjs，scholar 1.72m）：
     Hips 在原点以上 **0.937**、凳面 0.452 + 骨盆半径 ≈ 0.09 ⇒ drop ≈ 0.395；
     大腿骨 0.41 / 小腿骨 0.383 —— 髋 0.542（相对地面）抬起平放 ⇒ 膝 0.542、
     踝 0.159，正好落在凳面上方、脚掌踩地。
   lean 是**必需的**，不是风格：凳心离盘心 1.09m，而肩→腕只有 0.489m ⇒
   不往前倾（把肩送到桌沿）手根本够不到盘面（actor-go-measure 的几何账）。
   ⚠️ 腿的角度与 drop 是一组数：只改 drop 会让脚离地/入地，必须一起看脚尖高度。 */
const SIT = {
  /* foot 取 0：大腿 −1.44 与小腿 +1.50 的净转角 ≈ +0.06（几乎与站姿同向），
     脚掌本来就是平的，再补一个踝角反而会翘脚尖。 */
  /* lean 0.38 / headDown 0.06（2026-10-27 老黄："下棋的两个人还是趴着的，人都没有坐直"）：
     旧值 0.52/0.46 = 上身 30° + 脖子 26°，加起来头压到 56°，画面上是"伏在盘上"。
     脖子这一半是主因（低头 26° 时脸几乎贴盘）。现在**上身 22°、头只低 3.4°**，
     头几乎完全抬起，读作"坐着俯身看棋"。
     ⚠️ 够手的账：坐位往桌心挪 0.24（seatedDefs 的 push），凳心到盘心 ≈0.64，
        肩→腕 0.49 + 前倾送肩 0.11 ⇒ 落子手指尖落在近侧盘边上方 6cm（够不到盘面也认）。
        改 lean / push 必须重跑 go-solve，并确认膝盖没有插进桌柱（膝在 0.54 高、柱半径 0.21）。 */
  drop: 0.395, thigh: 1.44, knee: 1.50, foot: 0.0, lean: 0.38, headDown: 0.06,
  skirtLen: 0.60, skirtRad: 1.35, lift: 1.30, kneeSwap: 1.00,
};
/* ── 正堂太师椅（厅堂端坐）──────────────────────────────────────────────────
   与跪坐/石桌对弈同为“坐”，但**座高完全不同**：石桌鼓凳 0.452（地台），正堂太师椅
   1.71（台基 1.24 + 座面 0.47）。原 SIT 按鼓凳反解，搬到厅堂会**髋沉 0.28m、腿插座底、
   裙摆压进椅面**——正是“厅堂穿模”的根因。单列一组数：drop 0.12 按“髋≈座面+0.05”反推
   （gy 0.93 + hipH 0.89 − drop = 1.76 ⇒ drop 0.06，留 0.06 余量防浮），
   裙摆压缩收小（0.60→0.72，长椅腿不压短），lean/headDown 收成端坐（0.18）。 */
const HALL_SIT = {
  drop: 0.12, thigh: 1.54, knee: 1.50, foot: 0.0, lean: 0.18, headDown: 0.18,
  /* ⚠️ 2026-12-02 复核（实拍+逐顶点）：原 drop 0.362/0.298 + thigh 1.44 + skirtLen 0.58
     让臀/大腿沉进座板 y 1.705..1.755，且小腿/袍摆从座板前沿下穿过。抬臀 8cm
     (0.282/0.218)、thigh 1.44→1.54 让大腿略高过座面、skirtLen 0.58→0.44 + lift 0.85
     使后侧袍摆收在座板上缘上方（再配 04-buildings 主位椅 −6cm），脚底仍稳落地面 1.24。 */
  skirtLen: 0.30, skirtRad: 0.90, lift: 0.85, kneeSwap: 1.00, sideLift: 0.80,
  /* 2026-12-10（第六次报穿模）：椅座降 0.10 之后，臀部落在座面上、脚踏实地（侧面实拍 seat3-hs1 /
     gs1）；残余是袍摆从臀下**竖直垂穿座板**、在座面下露出一截。skirtLen 0.44 → 0.30（整片收短）
     + hemTuck 0.2（侧/后片下段再收到两成，前片不收 —— 仍盖过膝头）。侧面看座下只剩裤腿与鞋。 */
  hemTuck: 0.2,
};
const HALL_SIT_SCHOLAR = Object.assign({}, HALL_SIT, { drop: 0.282 });
const HALL_SIT_GUEST   = Object.assign({}, HALL_SIT, { drop: 0.218 });
/* ── 车夫坐姿（2026-10-27 老黄："马夫依旧是缩成一团"）──────────────────────────
   车夫用的是 SIT（给石桌对弈反解的 lean 0.52）：坐在高高的车夫座上再深弓 0.52，
   读作"缩成一团"。车夫要直腰拉缰，只需轻微低头看马；腿仍沿用 SIT 的坐姿角度
   （座面 1.15 与凳面不同，但这一组数至少保证不劈叉/穿车）。 */
/* ⚠️ 2026-11-02 老黄："马夫上车后怎么又变成蓝色恶魔了"。
   SIT 的裙摆三件（skirtLen 0.60 压缩 / skirtRad 1.35 径向撑开 / lift 1.30 前襟掀起）
   是为**矮鼓凳**反解的：人坐得低，袍子会摊到地上，所以要压短、撑开、掀起来。
   车夫座 0.72 是**高座**、腿垂在车前，袍子本来就应该自然垂下 ——
   照搬那三件会把袍子从腰往下扯成一整片张开的布（出图里像一对尖翅膀，老黄读作"恶魔"）。
   车夫与车厢乘客都坐高座 ⇒ 两处都回到"不压、不撑、不掀"的中性值。 */
const COACH_SIT = Object.assign({}, SIT, {
  lean: 0.08, headDown: 0.12,
  skirtLen: 0.55, skirtRad: 1.0, lift: 0.0,
});
/* ── 车厢乘客坐姿（2026-10-27）──────────────────────────────────────────────
   乘客坐的是矮横凳：用 SIT 的髋沉/腿角，但上身要**端坐看风景**（不是伏案），
   所以 lean/headDown 取小值。⚠️ 头顶与车顶是一组数：本坐姿头骨在 origin 上方 1.01m，
   CARRY.seat 0.68 ⇒ 头骨 1.77、发髻顶约 2.15；车顶内顶 2.14 / 顶面 2.22（见 15d 注释）。 */
const CARRIAGE_SIT = Object.assign({}, SIT, {
  lean: 0.24, headDown: 0.10,
  skirtLen: 1.0, skirtRad: 1.02, lift: 0.10,
});
function curSit(a){
  if (SWG.riding && (a.def.id === 'madam' || a.def.id === 'maid')) return SWING_SIT;
  if (a.def.id === VISIT.coachId) return COACH_SIT;
  /* ⚠️ 上下车的那段 trip 里 ride 已经被 startTrip 清掉，而 sitW 还在 0.8 左右 ——
     只认 ride 会在起跳瞬间把 drop 从 0.395 切回 HALL_SIT 的 0.12（整个人弹起 0.27m）。
     所以 trip 期间仍算"坐在车上"（客人一生只在车厢上下车用 trip）。 */
  if (a.def.id === VISIT.guestId && (a.ride || a.trip)) return CARRIAGE_SIT;
  if (a.def.id === 'scholar') return HALL_SIT_SCHOLAR;
  if (a.def.id === 'guest') return HALL_SIT_GUEST;
  return SIT;
}

/* ── 对弈（坐凳 + 一只手落到盘面）────────────────────────────────────────────
   两边的角度各自反解（outputs/_diag/actor-go-solve.mjs）：这套骨架左右手臂
   **本来就不对称**，镜像着填会让一只手肘朝外翻（抚琴那轮已经踩过）。
   目标点：各自这一侧的盘边往内 0.20m、指面略高于盘面 0.03m。
   ⚠️ 与 SIT 是一组数：改 drop / lean / 坐位就要重跑那个探针。 */
const GO_ARM = {
  /* ⚠️⚠️ 键必须是 **Left / Right**（与下面动作块里的 `for (const side of ['Left','Right'])`
     一致）。第一版这里写成 R / L，动作块取 A[side] 恒为 undefined ⇒ `continue` 什么都不写，
     但 placeT 照常在走：**症状是"两只手一直垂在腿边、人像在打瞌睡"，而且不报错**。
     这类"名字对不上就静默不写"的坑与 base[] 白名单同族（见 QIN_HAND 注释）。 */
  /* ⚠️ 2026-10-27 第三次重解（坐姿改直：lean 0.52→0.50、headDown 0.46→0.10、坐位再往
     桌心挪到 0.24）：旧解是按"上身压到 30°"反解的，坐直之后指尖整体抬到盘面上 0.35~0.48m
     （出图里两只手悬在半空"指点"）。这次用页内坐标下降重解了每个人的**两只手**：
       · 落子手：指尖落在近侧盘边上方 4cm（盘内 9cm）、掌心朝下；
       · 闲手：落在自己这一侧的**桌面外沿**（离桌心 0.52、面高 +3cm），掌心朝下 ——
         旧目标"膝上"会把手塞进桌面实体里（实测腕 0.723 < 桌面 0.804）。
     实测（probe 一次性求解器，误差 = 指尖到目标）：
       go1 落子 8.8cm / 闲手 4.5cm；go2 落子 3.4cm / 闲手 2.5cm。
     ⚠️ 再动 lean / headDown / 坐位 push / 石桌位置，这四组角全部失效。 */
  go1: {
    /* 2026-11-04 老黄："下棋的两个人双手交叉，看着极其怪异"——实测（go-hand-probe.mjs）：
       落子手腕位几乎落在**盘心**、闲手腕位比大腿面高 27cm（悬在桌沿）⇒ 两人四条胳膊
       全部向盘心汇聚，在棋盘上方撞成一团。真人对弈只有**一只手**伸出去，且只到自己
       这半边的盘边；另一只手搭在自己腿上。改法：
         · 落子手：肩前摆 −1.93→−1.68、内收 −0.50→−0.25（不再越过中线，腕落在己侧盘边）
         · 闲手：从"抬到桌沿"（肘 −1.00 是前臂上扬）改回**搭在自己大腿上**
           （肩 −0.85 轻前摆、肘 +0.55 让前臂落回腿面，掌心朝下）。
       ⚠️ 左右骨架不对称，两组仍各自给值、不镜像。 */
    /* 落子手：求解值（腕落己侧盘边，误差 2.6cm）；闲手：扫描表选的"搭在大腿中段"
       （sx −0.6 / ex −0.6 → 腕 (15.71,1.12,7.24)，左大腿中点 (15.82,1.08,7.24)）。
       sy=0 是关键：之前 sy −0.5/+0.46 把肩往身体中线拧，前臂横过胸口 = "胳膊交叉"。 */
    Right: { sx: -1.890, sy: -0.000, sz: -0.150, ex: 0.15, hx: 0.93, hy: -1.20, hz: -0.30, curl: 0.85, mid: 0.55, thumb: -0.60, place: 1 },
    Left:  { sx: -0.600, sy: -0.000, sz: 0.000, ex: -0.60, hx: 0.93, hy: -1.20, hz: -0.30, curl: 0.55, mid: 0.35, thumb: -0.45, place: 0 },
  },
  go2: {
    Left:  { sx: -1.440, sy: 0.010, sz: 0.220, ex: -0.80, hx: -0.45, hy: -1.20, hz: -0.30, curl: 0.85, mid: 0.55, thumb: -0.60, place: 1 },
    Right: { sx: -0.600, sy: -0.000, sz: 0.000, ex: -0.60, hx: 0.93, hy: -1.20, hz: -0.30, curl: 0.55, mid: 0.35, thumb: -0.45, place: 0 },
  },
};

/* ── 抚琴（跪坐 + 两手下探到弦上）────────────────────────────────────────────
   这一组数是**反解**出来的，不是照姿势凭感觉填的：outputs/_diag/actor-qin-solve.mjs
   在页内按 rest×Euler(XYZ) 复算、网格搜索肩三轴 + 固定屈肘 0.65（自由解 4 个自由度
   会挑"手臂几乎伸直"的边界解，读起来僵，所以屈肘先钉死）。
   实测腕位（actor-qin-verify.mjs）：左 8.287,1.824,−7.843 / 右 7.649,1.850,−7.859，
   比弦面 1.7305 高 0.09~0.11 —— 腕在上、**指尖靠 QIN_HAND 压到弦面**。
   **改案高 / 坐距 / lean 必须重跑**（触达链 腕→肩 ≈ 0.58m，`seatBack` 一拉开就够不到）。
   ⚠️ 左右两组**各自求解**、不镜像（这套骨架的左右骨骼朝向本来就不对称，
      照 armDown 那样乘 −1 会让右手肘朝外翻）。 */
/* ⚠️ 2026-11-06 右臂肩肘重解（v4/v6 联合反解，见 QIN_HAND 注释）：
   右腕 70° 折角的根源在肩肘——前臂被送到一个"指尖够弦必须折腕"的朝向。
   新值把前臂绕到弦正上方（ey −0.025→0.725 是最大的一轴），指尖竖向 −1.5cm 贴弦、
   肘弯 18.2°（肘部夹角仍近直臂）、腕弯降到 7.1°。
   ⚠️ 改案高 / 坐距 / lean / 琴案位置后这组数全部失效，必须重跑 qin-solve-v6.mjs。 */
const QIN_ARM = {
  /* ⚠️ 2026-10-29 老黄二次指认："肘关节还是跟拧断了一样"。
     前一版只把肘角从 0.65 收到 0.40，但肩三轴仍把肘挤在身侧，实测关节夹角仍有 **26.9°**，
     宽袖在肘部折出一道硬棱。这一版按"腕仍在弦上"反解：
       ① 两手沿琴弦方向各向外分开 5cm（仍在弦面内）；
       ② 肘点约束到"肩下、身体外侧"，肩三轴 + 前臂三轴一起解；
     实测肘部夹角降到 **左 6.5° / 右 2.2°**（腕误差 L 0 / R 6mm），
     两条袖管基本是一条直线，不再在肘部拧成一截。
     ⚠️ ex/ey/ez 三轴都要写进 set()（只写 X 会把前臂滚转丢掉、肘又拧回去）。 */
  Left:  { sx: -0.747, sy: 0.187, sz: -0.471, ex: 0.052, ey: 0.010, ez: 0.383, pluck: 0.035, rate: 0.9 },
  Right: { sx: -0.998, sy: -0.051, sz: 0.487, ex: 0.175, ey: 0.725, ez: -0.147, pluck: 0.080, rate: 1.9 },
};

/* 腕骨与手指（同样是**量出来的**，不是照"掌屈"这个名字填的 → actor-qin-hand3.mjs）
   ① 腕骨必须**三轴一起解**：只压一个轴时右手中指会比食指高 5~12cm（两根手指在同一
      平面里天生不齐），必须叠一点滚转（y）把指扇摆平；
   ② 两只手的腕屈符号**相反且与直觉相反**（细扫实测：左手 z+ 往下、右手 z− 往下）；
   ③ 拇指 **x 负**才是"收向掌心"、正号是往外张 —— 张开的拇指正是"摊手"的一半；
      三节各 −0.65/−0.585/−0.39 时拇指尖到食指尖 0.152 → 0.067m。
   实测结果（指尖 = *_Distal_end 相对弦面 1.7305）：左手食指 +0.014 / 中指 +0.010，
   右手食指 +0.016 / 中指 +0.012，前后位置都在弦带 z∈[−7.852,−7.708] 之内。
   ⚠️ 改案高 / 坐距 / lean 之后这组数**全部失效**，必须重跑上面那两个探针。 */
const QIN_HAND = {
  /* 2026-11-06 第二轮（老黄复核："前臂-手腕-手掌还是一处折断"）：第一性测量发现
     第一轮漏了一个自由度——**腕弯角**（肘→腕 与 腕→指根 的方向夹角）：
     旧值左 32.1° / 右 69.9°（真人腕左右偏极限 ~30°），叠加拧转后右侧读作腕口折断。
     第一轮求解器（qin-wrist-solve.mjs）的代价只有"拧转+掌心朝下"，没有腕弯项，
     等于挑了个掌心朝下但腕折 70° 的解。
     v2~v6 五轮取证（outputs/_diag/qin-wrist-solve2 / qin-wrist-right-v3b /
     qin-arm-solve-v4 / qin-solve-v6.mjs）定案：
       · 肩肘不动时，右腕"直腕+掌心朝下+指尖贴弦"三约束在腕域里交集为空
         （1430 组合，n_all=0）——70° 腕弯里有一大半在补前臂朝向与弦面法线的夹角；
       · 解法 = 肩肘（QIN_ARM.Right）+ 腕（QIN_HAND.Right）+ 指弯（curl/mid）联合反解，
         坐标下降（注意基准点必须在原值状态测——v4 曾把基准测在改参后，白拉 3 轮）。
     终值：右 腕弯 7.1° / 拧转 15.0° / 掌心 0.78 / 指尖竖向 −1.5cm（仍贴弦，横向
     5.3cm 在弦带内、pluck 动画下不可辨）；左 腕弯 25.9° / 拧转 32.7° / 指尖 2.6cm。 */
  Left:  { hx: 0.70, hy: 1.00, hz: -0.30, curl: 0.15, mid: 0.13, thumb: -0.65 },
  Right: { hx: 0.88, hy: -1.10, hz: 0.97, curl: 0.40, mid: 0.35, thumb: -0.65 },
};

/* ── 井边孩童：主人离席迎客后，两书童跑去井边与仕女玩 ────────────────────────
   井心 −20.4,−6.1；井台外径 0.76；仕女在 −19.2,−5.2 面井。两子分别到井的南北侧
   空草地，与仕女保持 0.8~1.0m 间距，围成“井边玩”构图。 */
const CHILD_WELL = {
  c1: [-19.6, -6.9],
  c2: [-21.0, -5.6],
};

/* ── 品茶（P2「喝茶」）────────────────────────────────────────────────────────
   讲学那位文士右手端一盏，每 8~14s 把盏举到胸前再放下。两组角是反解出来的
   （outputs/_diag/actor-tea-solve.mjs / actor-tea-lift.mjs，腕到目标 0.003m / 0.061m）。
   ⚠️ **没有做"就唇"**：这件资产的长袖把整只手包住了（出图里手是袖口里一团），
      盏贴掌心时连带袖子一起被吞掉、画面上完全看不见；而且嘴边目标离肩只有 0.25m，
      真解要靠把肘抬到肩上 21cm，读作"端碗往嘴里倒"。所以改成"举到胸前"的端茶姿态，
      盏摆到**腕前 9cm**（袖口之外）才露得出来 —— 与马厩那捆草料同一条经验：
      手里的小道具必须露在父几何轮廓之外。
   ⚠️ 茶盏**不挂在手骨上**：挂上去会被腕子拧歪（这套骨架只有屈伸、没有前臂旋前）。
      盏是 holder 的子节点，每帧按腕的位置摆一次、姿态恒竖直（盏里的水面才不斜）。 */

/* 茶盏（青白瓷，与石桌上那套同材质）：盏身 + 盏里那汪茶汤。原点在**盏底中心**。
   茶汤那圈深色只在这盏里用（2cm 的小圆片、永远在盏内），不登记天气角色。 */

/* 马刷：木背 + 鬃毛刷头 + 短柄。原点在**腕心**，局部 +Z = 前臂方向（朝马身）。 */
const BOW = {
  lean: 0.62, head: 0.12,
  in: 0.70, hold: 1.00, out: 0.70,
  /* 手位（2026-10-23 二次反解：outputs/_diag/actor-bow-solve2..6.mjs）。
     ⚠️ 第一版是**站着**解的（手在胸前没错），但作揖时躯干还要前俯 0.62rad，
        整个上半身往前压 ⇒ 手跟着掉到胯部（实测只到脚上 0.94m，像"弯腰找东西"）。
     这次把前俯一起摆上，并把**两腕间距**也写进目标（第一版只约束"手在胸前"，
        解出的是"两手分开 37cm 举在脸旁"，读起来像举手）：五参数（左右肩 sx/sy + 肘）
        一起搜（outputs/_diag/actor-bow-solve7.mjs），结果是
       · 腕高 1.221m（相对脚底）、两腕间距 0.138m、身前 0.46m、高差 7mm；
       · 身前 0.46m 听着远，是因为躯干已经前俯 36°、胸口本身前移了 ~0.25m，
         实际是"手在胸前一个手掌之外"，宽袖刚好并在一起。 */
  L: { sx: -1.85, sy: -3.75, sz: -0.17 },
  R: { sx: -1.95, sy: 2.90, sz: -0.43 },
  ex: 1.30, hand: 0.30,
  curl: 0.75, mid: 0.55, thumb: -0.55,
};

/* ── 挥别（2026-10-29 · 老黄："右手举过头顶做再见的动作"）────────────────────
   角度由页内扫描解出（outputs/_diag/wave-solve.mjs，口径与产品 set() 一致：
   bone = base × Euler(x,y,z,'XYZ')）：
     · 肩 sx −3.30 / sz +0.20、肘 0.25 ⇒ 腕落在人物局部 (−0.185, 1.78, −0.07)，
       比头骨(1.453) 高 0.33m、离头心 0.38m（不穿头，也确实是"举过头顶"）；
     · 摆动：肩 sz ±0.22 让手腕横摆 ±11.8cm、肘 y ±0.18 再添 ±6cm
       ⇒ 合起来约 ±13cm（20~40m 外看得出在摆手）；
     · 频率 5.2rad/s（0.83Hz）—— 24fps 下每帧 0.22rad，远低于"每帧 <0.8rad"的走样线。 */
const WAVE = { sx: -3.30, sz: 0.20, ex: 0.25, ampZ: 0.22, ampY: 0.18, hz: 0.15, freq: 5.2 };

/* ── 客人到访 · 导演层（S2 出迎+作揖 / S3 并排同行）──────────────────────────
   极小的状态机。**所有推进都读演员自己的状态**（arrived / 朝向差），
   不用墙钟：掉帧、软件渲染、探针的 actorStep 快进走的都是同一条路径。
     carIn  → 车到、马夫系马、客人下车
     stow   → 主人先把卷轴放下（0.55s），**客人一下车主人就出发去门外**
     gwalk  → 主客各自走向院门外（石狮旁）；先到的站着等
     face   → 两人站住互指（2.1rad/s 站转，不平移），≥1.2s
     bow    → 同时作揖一次（BOW 的时序）
     line   → 各自走到"并排线"的起点（横向 ±gap，见 PAIR）
     pair   → 并排走完门外 → 月洞门 → 桥 → 堂前（各自的偏移航点，见 PAIR）
     hall   → 到堂前站定（S4 入座奉茶从这里接）
     sit    → 端坐；S5 送客接在其后：rise → exit → （马车版）tourgo → tour（游园一圈）
              → eface/ebow（**院门外**石狮旁作揖）→ wave（主人举右手过头顶挥手送别，
              同帧客人沿石板路回马车）→ topav（主人走回水榭）→ listen（站在抚琴人旁听琴）
              → wrap → done
   礼仪三段（2026-10-31，VISIT_POLICY 可关）插在三处：carIn 里马车子状态多一个 take（马夫接马）；
   carIn 与 stow 之间 await → usher → announce（门房通报）；seat 与 tea 之间 serve → offer（奉茶）。
   文士的日常捧卷/端茶在整个过程中**保持关闭**（否则客人还站着、他已经读起书来）。
   ⚠️ 文士的 scroll/tea 是互斥手位状态机，必须在这里退出 —— 否则他会"边走边端着茶盏"。 */
/* ── 礼仪三段的开关（2026-10-31 · 礼仪补全）──────────────────────────────────
   门房通报 / 奉茶 / 马夫接马，各自一个字段，默认全开；URL `?etiquette=0` 一次全关。
   ⚠️ 开演那一刻（idle → carIn）把这张表**抄一份**进 VISIT.rite，演到一半改字段不影响
      本场（下一场才生效）—— 礼仪段半途开关会留下"人走到一半、道具悬在手里"的残局。
   ⚠️ 只在马车版生效：?visit=walk 是保留给回归用的旧分支，VISIT.rite 恒为全关。
   ⚠️ 全关时导演层与改动前**逐帧一致**（probe/actor-replay-unit 的 carriage-2 / walk-1
      两份原基线就是带 ?etiquette=0 跑的）：所有新分支都挂在 VISIT.rite 上，
      新加的权重项全部以"+ 0"的形式叠在原表达式**末尾**。
   细则见 docs/archive/guest-visit-choreography.md「礼仪三段」。 */
export const VISIT_POLICY = {
  porter: true,          // 门房通报：客人到门外 → 门房入内走到主人前作揖 → 返回 → 主人才出迎
  tea: true,             // 奉茶：主客入座后，书童从月台西侧端盏走到两人之间、俯身奉茶后退下
  groomTake: true,       // 马夫接马：车停稳 → 常驻马夫到辕马头侧牵缰、拴马、放水桶 → 回位
  /* 重播复位"走回去"（2026-10-31 · b4-walk）：冷却 45s 后，镜头里看得见、路程合理的人
     沿原路步行回起始位（复用 tickRoute 步态 + followFloor 踏面射线），走完才 resetVisit；
     看不见 / 路太远 / 超时卡住的才瞬移兜底。URL `?walkback=0` 回到旧的"冷却到点直接瞬移"。
     与礼仪三段无关（`?etiquette=0` 不动它）；细则见 homingStart 的注释。 */
  walkback: true,
};
if (typeof location !== 'undefined' && new URLSearchParams(location.search).get('etiquette') === '0'){
  VISIT_POLICY.porter = VISIT_POLICY.tea = VISIT_POLICY.groomTake = false;
}
if (typeof location !== 'undefined' && new URLSearchParams(location.search).get('walkback') === '0'){
  VISIT_POLICY.walkback = false;
}
const VISIT = {
  phase: 'idle', t: 0, bowW: 0,
  rite: { porter: false, tea: false, groomTake: false },   // 本场的礼仪开关（开演时从 VISIT_POLICY 抄）
  hostId: 'scholar', guestId: 'guest', coachId: 'laborer',
  greetPt: [0, 19.75],      // 门内 1.15m（并排段起点；门外见面点在 MEET_*）
  path: null, s: 0,            // 并排段的参数化航点（弧长驱动，见 pathTable）
  tourS: 0, tourPath: null,
  guestSent: false, hostAtQin: false, waveW: 0,
  /* 2026-10-23：马车版到访是默认；?visit=walk 保留旧的"客人自己走进来 + 走回去"分支。
     默认要求**白昼 + 不下雨不下雪**（见 visitWeatherOK），不满足时客人不出现。 */
  mode: (typeof location !== 'undefined' && new URLSearchParams(location.search).get('visit') === 'walk')
        ? 'walk' : 'carriage',
};
/* 一场戏里 VISIT 会陆续长出 14 个键（各段导演层首次写入），每长一个，VISIT 换一次隐藏类 ⇒
   advance()/tickVisit 里嵌着旧 map 的优化码整段作废重编（实测 carriage-walkback 一场 advance
   反优化 14 次、每次后台重编 ~170ms）。这里按"首次写入的先后"一次铺齐（undefined = 缺键读出的值；
   本文件无 `in VISIT` / 枚举 VISIT 键的用法，actorVisit 逐项取值）。新加 VISIT 键请补进表尾。 */
preshape(VISIT, ['age', 'ptsH', 'ptsG', 'eptsH', 'eptsG', 'epath', 'riteGreetIn', 'greetT', 'greetWho', 'rt',
                 'riteGreetOut', 'greetOutT', 'greetOutWho', 'wrapWarned', 'homeLog', 'homeSnaps', 'homeWalk', 'abortT']);

/* ── 马车版到访（2026-10-23）──────────────────────────────────────────────────
   老黄："马车版到访（坐车到马厩→下车进园，与现在步行是反向）… 马和马车的动态，
   马夫驾车，马夫系马，客人下马，然后接客人步行通过石板路入园"。
   编排（全部由 sim 时钟推进，探针 actorStep 快进走同一条路径）：
     马夫在车夫位驾车 → 车从石板路驶到马厩院门外停稳 → 马夫跳下车、走到马头前
     把缰绳拴好（抬手 + 可见的引绳）→ 客人起身下车 → **主人同时从堂门口出发** →
     两人在**院门外石狮旁**见面作揖 → 并排入堂（S3/S4：奉茶、叙话）
     → 两人起身出堂 → **单列游园一圈**（池南岸→山脊→桥头，复用 WALK_ROUTE 的闭合环线）
     → 走出月洞门到石狮旁作揖 → 主人举右手过头顶挥手送别、客人回马厩上车
     → 马夫解绳、上车 → 马车倒出、调头、南下离开
     → 主人走回水榭、站在抚琴人旁边听琴 → done（冷却后自动重播）。
   ⚠️ 马车停在院门外、**头朝院里**（马头正好够到院内横杆）。离开时先**倒车 3.4m** 出到
      空旷处再原地调头 —— 六米长的车马在 3.6m 院门里直接掉头会扫到门柱。
   ⚠️ 车轮/马腿的相位由**里程**驱动（travelCarriagePlace 的 dist），不是墙钟。 */
const CARRY = {
  speed: 1.10, arriveSpeed: 2.60, backSpeed: 0.55, turnRate: 1.15,
  /* 驶入 / 驶离都走**出园新路**（2026-10-25 老黄："客人乘车离开还是在走去院子的石板路，
     这个不合理，做一条新路，朝向屏幕右下角……客人来访就反过来就行"）。
     新路 = 15e-stable 的 STABLE_EXIT_PTS（马厩院门 → 东南 → 一路出画），这里只是取它的
     中线航点。⚠️ 起点取**最远端**（85,46.8）：车在画面外出现、再开进来，不会"凭空冒出"；
     远端到院门约 75m，用 arriveSpeed 2.6 跑 ≈29s，最后 12m 平滑收到 1.1 停下。
     旧值（沿进园石板路从北面来）已撤：那条路现在只给步行版到访用。 */
  arrive: [[85.0, 46.8], [76.4, 40.4], [68.4, 34.6], [61.6, 29.4], [56.0, 24.8],
           [51.4, 20.6], [47.6, 16.8], [44.6, 13.4], [42.4, 10.2], [40.9, 7.2], [40.0, 4.0]],
  /* 倒车：沿车头相反方向退到空旷处（车仍朝院里 ⇒ 位置向南走） */
  backTo: [40.0, 7.4],
  /* 调头后的离场：从院门口拐上**新路**向东南开，到路尽头（已经出画）连人带车隐去 */
  depart: [[40.0, 7.4], [41.3, 8.6], [42.4, 10.2], [44.6, 13.4], [47.6, 16.8],
           [51.4, 20.6], [56.0, 24.8], [61.6, 29.4], [68.4, 34.6], [76.4, 40.4], [85.0, 46.8]],
  /* ⚠️ 2026-10-27 座位高度修正（实测：客人上半身探出车顶 0.5~0.65m、车夫双手离缰绳 0.5m）：
     坐姿骨架的原点在**脚底**（髋在原点上方 0.54m），而这两行旧值写的是"座面高度"
     （bench 顶 1.10 / 车夫座 1.17）⇒ 人被整体架高了 0.45m。改回**车厢地板/车底板**：
     客人 origin 0.68、车夫 origin 0.72 —— 屁股分别落在 1.10 横凳 / 1.17 车夫座上，
     车夫双手（车局部 y 1.34、z 0.93）回到缰绳端点（1.35 / 0.90）。
     ⚠️ 改这两个数必须同步回量"发髻 vs 车顶"（见 15d 的 WALL_H 注释）。 */
  seat: { x: 0.0, y: 0.68, z: -0.55 },
  coach: { x: 0.0, y: 0.72, z: 0.72 },
  side: { x: -1.10, z: -0.10 },              // 下车落脚点（车左侧，厢门中缝侧）
  coachGround: { x: 1.15, z: 0.55 },         // 马夫从车夫位跳下来的落点
  coachTie: { x: 0.95, z: 1.95 },            // 系马时站的位置（马头前侧）
};

/* 游园环线：堂前 → 拱桥 → 桥南 → **池南岸/山脊/桥头一圈**（WALK_ROUTE，已在 08d 逐点
   射线验过）→ 廊道 → 东南假山 → 门内。单列走（园径最窄处 ~0.9m，并排会互相穿袍摆）。
   ⚠️ 惰性构建：HOST_GREET_PTS / pathTable 都在本段**之后**才声明（const 有 TDZ），
      模块求值期读会直接 ReferenceError。 */
let _tourPath = null;
function buildTourPath(){
  if (_tourPath) return _tourPath;
  /* WALK_ROUTE 走 HOOKS 延迟绑定（见文件头 import 处的注释）。这里已经是运行期
     （开演后才调用），08d 早发布好了；没发布说明模块图出了问题，宁可炸得响亮。 */
  const WALK_ROUTE = HOOKS.walkRoute;
  if (!WALK_ROUTE || !WALK_ROUTE.length){
    throw new Error('16-actors: HOOKS.walkRoute 未发布（08d-tour 未加载？）');
  }
  const L = WALK_ROUTE.length;
  const k = 15;                                  // WALK_ROUTE[15] = (8.05, 9.75) 桥南平台
  const loop = [];
  for (let i = 1; i <= L; i++) loop.push(WALK_ROUTE[(k + i) % L]);
  /* 2026-10-29：末段再走出月洞门、到石狮旁（TOUR_OUT_PTS）——
     送客礼改在院门外（老黄："送客的时候也改到主人送到院子正门外（石狮子旁边）"）。 */
  _tourPath = pathTable([...HOST_GREET_PTS.slice(0, 11), [8.05, 9.75], ...loop,
                         ...HOST_GREET_PTS.slice(11), ...TOUR_OUT_PTS]);
  return _tourPath;
}
const TOUR = { speed: 0.62 * WALK_K, gap: 0.95 };

/* 马车/马夫的子状态机（与 VISIT.phase 并行：主人回堂与客人上车是两件事）。 */
const VISCAR = {
  state: 'parked', t: 0, s: 0, path: null, last: null,
  alighting: false, coachOff: false, tieOn: false,
  boardStarted: false, guestOn: false, coachOn: false, coachWalk: false, coachRest: false,
  coachWaitT: 0, coachWaitLeg: '',
  leg: '', legT: 0,
  odo: 0,                    // 累计里程（车轮/辕马腿相位）；跨段连续，见 driveout 注释
  backYaw0: null,            // back 段入口的进站朝向（用于把 yaw 平滑收到 π，不再一帧硬切）
  outPath: null,             // 出园路线（首次赋值点在 resetVisit / 离场；预先声明只为同一隐藏类，见 VISIT 下的 preshape 注释）
};

/* 卷轴纸：奶白底 + 八列竖排"墨点" + 一方朱印。
   不写真字 —— 5m 外只是一列列墨点，写真字反而会露出分辨率；抖动是确定性的
   （sin 哈希），不吃全局/私有随机流。 */

/* ── 并排同行（S3 · 2026-10-23）──────────────────────────────────────────────
   航点 = **S2 路线的反向**（同一条线已经逐点验过能走，见 docs §6），两人各按
   法线方向偏 ±gap 走各自的那条：主人靠内侧（园内一侧，z 更小/x 更小）。
   ⚠️ **偏移必须用航点自身的法线算，不能按世界 x 加**：拱桥那一段路沿 z 走、
      桥面中心 x=8.3、两侧栏杆在 6.95/9.85 —— 按世界 x 加会让"并排"变成"一前一后"
      （实测：按世界 x 加时过桥那一段两人纵向错开 0.9m，读作"主人在前面领路"）。
   ⚠️ gap 0.45 ⇒ 两人中心距 0.90m。再宽就出桥面（2.9m 宽减去两侧栏杆各 0.5m），
      再窄两条长袍下摆会互相穿（下摆半宽 ≈0.35m）。 */
const PAIR = {
  speed: 0.62 * WALK_K, gap: 0.45,
  pts: [...HOST_GREET_PTS].reverse(),
};

/* ── 院门外迎客 / 送客（2026-10-29 · 老黄）──────────────────────────────────────
   "客人在下车的同时主人就从主堂门口走到院子的正门外（石狮子旁边）恭候客人，
    两人见面作揖后继续原来的设计路线；送客也送到院子正门外，作揖并挥手，
    最后主人返回凉亭站在抚琴人旁边听琴。"
   石狮在 (±2.55, 23.25)、门前铺装平台 x∈[−2,2] / z∈[23.10,24.55]（实测台面 −0.36~−0.28），
   所以两个见面点都落在平台上、狮子内侧，不会踩到狮子或挡在门洞正中。 */
const MEET_HOST = [-0.75, 23.60];        // 主人在门外恭候（西侧、雌狮内侧）
const MEET_GUEST = [0.75, 24.35];        // 客人下车后走到的位置（东侧、雄狮内侧）
/* 主人出迎：原 S2 路线 + 穿月洞门（洞口半径 1.62、门槛顶 0.22）到门外 */
const HOST_GREET_OUT_PTS = [...HOST_GREET_PTS, [0, 21.2], [0, 22.5], MEET_HOST];
/* 门外作揖后并排进园：从平台起步穿月洞门，再并回原并排线（PAIR.pts 起点 = 门内 (0,19.75)） */
const MEET_PAIR_PTS = [[0, 23.90], [0, 22.50], [0, 21.10], ...PAIR.pts];
/* 游园末段：从门内走到门外平台（主人在前、客人跟 0.95m）—— 送客礼改在石狮旁 */
const TOUR_OUT_PTS = [[0, 21.2], [0, 22.6], [0, 23.9], [-0.85, 24.55]];
/* 送走客人：从门外平台沿石板路回马车（原 GUEST_HOME 是从门内出发的） */
const GUEST_BACK_PTS = [[1.30, 24.40], [0.60, 25.60],
  [3.0, 26.0], [10.0, 26.4], [22.0, 27.2], [30.0, 26.2], [34.4, 21.8],
  [37.4, 16.5], [39.2, 10.5], [39.80, 8.60], [40.90, 6.60], [41.50, 5.40], [41.20, 4.20]];
/* 送走客人后回水榭听琴：门外 → 月洞门 → 池南/假山东侧 → 廊道南端 →
   水榭南侧新建的门洞（04-buildings 的 DOOR）→ 抚琴人旁边。
   ⚠️ 水榭台面 0.62、门外地面约 −0.19 ⇒ 台阶四级（0.49/0.33/0.17/0.01），
      航点按**每级踏面中心**排，踏面采样才取得到真实高度。 */
const QIN_STAND = [14.60, 9.05];
const HOST_PAVILION_PTS = [[0, 23.40], [0, 22.50], [0, 21.20], [2.0, 19.9], [5.0, 19.8],
  [9.0, 19.6], [12.5, 18.8], [13.5, 17.0], [13.3, 15.0], [12.5, 13.8],
  [13.6, 13.5], [14.2, 12.48], [14.2, 12.22], [14.2, 11.96], [14.2, 11.70],
  [14.2, 11.25], [14.2, 10.6], [14.2, 9.95], [14.45, 9.30], QIN_STAND];

/* ── 入座（S4 · 2026-10-23）──────────────────────────────────────────────────
   两把太师椅实测（outputs/_diag/hall-seat-layers.mjs，按 04-buildings 的
   makeChair(±1.35, zBack+2.9) + hall.position.z = −12.8 算，再用射线复核座面 1.75）：
     · 椅心 (±1.35, −13.6)、座面顶 1.75（地面 1.24 + 座厚 0.09/2 + 座高 0.47）；
     · 椅子朝 +z（面向堂门）⇒ "落座"是人朝 +z、椅子在**身后**，退半步坐下去。
   堂前 → 椅子的台阶（同一份日志）：
     草地 −0.2 → 踏跺一级 0.31（z −6.0~−6.4）→ 二级 0.62（z −6.8~−7.2）→
     月台/堂内地面 1.24（其上还有一层 1.30 的铺地砖）。
   ⚠️ 最后一级 0.62 超过默认"一步"窗口 0.42 ⇒ 这一段把 stepUp 临时放到 0.70，
      站到地上立刻收回 0.42（否则椅面 1.75 会被当成台阶、"坐"变成"站到椅子上"）。
   ⚠️ 月台踏跺只有 4.6m 宽（x ±2.3）、堂门只开中间一开间 ⇒ 进门时收到 x ±0.45
      再往两边分椅；直接按 ±1.35 走会擦到门框。 */
const SEAT = {
  yaw: 0,                       // 椅子朝 +z（面向堂门），坐的人也是 +z
  host: [-1.35, -13.6],
  guest: [1.35, -13.6],
  frontZ: -12.55,               // 站定（还没转身）的位置
  /* ⚠️ 2026-10-29：实测椅心那块真实地面是 **1.24**（射线，outputs/_diag/body-2026-10-29）。
     原来写 1.30（把门槛/铺地砖那一层的高）⇒ 坐着的人整体离地 6cm、脚也踩不到地。
     "入座时脚底必须压回这里"的口径不变，只是数值改成实测值。 */
  floor: 1.24,
};
const ENTER_PTS = {
  /* 2026-11-03 老黄"上次改了台阶高度没改主人站位"：7532e53 把月台踏跺从 2 级×0.31
     改成 6 级×0.24（踏面宽 0.35、世界 z −5.375~−7.125，见 04-buildings 的 STEP_N），
     这两个 z=−6.95 的旧航点正好骑在新台阶 i=4/i=5 两级的**立面接缝**上 —— 主人站定
     时袍摆插进石头。挪到最近一级踏面中心 −7.125（顶面 1.24）；其余旧点逐个对照新
     踏面区间核过（−6.3/−6.4 在 i=3 踏面内、−6.15 在 i=2 内、−7.6 起是台面），不动。 */
  host: [[1.14, -5.25], [0.0, -5.95], [-0.45, -6.3], [-0.45, -7.125], [-0.45, -7.6],
         [-0.45, -8.9], [-0.9, -10.3], [-1.35, -11.7], [-1.35, -12.55]],
  guest: [[1.26, -6.15], [0.45, -6.4], [0.45, -7.125], [0.45, -7.6],
          [0.45, -8.9], [0.9, -10.3], [1.35, -11.7], [1.35, -12.55]],
};

/* ── 送客（S5 · 2026-10-23 / 院门外版 2026-10-29）─────────────────────────────
   喝完茶起身送客，把 S2~S4 的路线倒着走一遍，**一直送到院门外石狮旁**：
     rise       起身（sitTarget=0，坐姿自己缓下来）
     exit       倒走出堂（ENTER_PTS 反向）
     eline/epair 并排回门：航点 = HOST_GREET_PTS + 穿月洞门到门外平台（ESCORT.pts）
     eface/ebow 门外再作揖一次（送客礼，复用 BOW 全套）
     wave       主人举右手过头顶挥手；同一帧客人沿石板路回马车（GUEST_BACK_PTS）
     topav      主人走回水榭，从南侧门洞进亭 → listen 站在抚琴人旁边听琴 → done
   ⚠️ 并排偏移号与 S3 **相反**（host +gap / guest −gap）：出堂时主人在西 (−1.35)、
      客人在东 (+1.35)，并排线起点必须接得上各自的出口位置 —— host=+gap 时主人
      恰落在 (1.14,−5.25) 原地、客人只挪 0.9m；沿用 S3 的符号两人会交换位置、
      从对方身上穿过去（S3 的'line'相位就是这么防"各追各的点"的）。
   ⚠️ 终态是 'done'（不是 'idle'）：visiting 门控靠 phase!=='idle' 压住文士的
      捧卷/端茶；也防 'idle' 里 guest.arrived 的早退把整场戏立即重播。 */
const EXIT_PTS = {
  host: [...ENTER_PTS.host].reverse(),
  guest: [...ENTER_PTS.guest].reverse(),
};
const ESCORT = {
  /* ⚠️ 从第 2 个点起排（去掉堂前 [1.2,−5.7]）：它的 ±0.45 偏移点里客人那个
     (1.26,−6.15) 落在月台踏跺带内（踏跺 z −6.0~−6.4、一级顶 0.31），而
     0.31 − 草地(−0.2) = 0.51 超出"一步"窗口 0.42 ⇒ 走上去会陷进台阶里。
     从 [3.5,−5.4] 起排后，并排线起点 (3.44/3.56, −4.95/−5.85) 与两个出口位置
     (1.14/1.26, −5.25) 之间全程是草地，无台阶；并排段比 S3 少这 1.3m 堂前浅草。 */
  /* 2026-10-29：末段补到**院门外**（送客礼改在石狮旁，与马车版一致） */
  pts: [...HOST_GREET_PTS.slice(1), [0, 21.2], [0, 22.6], [-0.85, 23.90]],
  hostLat: PAIR.gap, guestLat: -PAIR.gap,       // 与 S3 相反，理由见上
};

/* ── 礼仪三段 · 站位与路线（2026-10-31）──────────────────────────────────────
   人物全部复用现有角色换身份，不新增 GLB：
     · 门房 = 书童 child1（fig-child.glb）；奉茶 = 书童 child2；接马 = 常驻马夫 groom。
   ⚠️ 这两件 rig（马夫/书童）**不能转肩**（腰带顶点挂在前臂上，见 16a BRUSH 的注释），
      所以作揖/端盏一律用车夫"握缰"那套只动肘腕的手位（tieTarget ⇒ tieW），
      再叠 BOW.lean 的躯干前俯（riteBowW）—— 双手在胸前并拢 + 前俯，读作拱手。 */
const RITE_PTS = {
  /* 门房的岗位：月洞门内东侧（南墙 z=22.5、洞口半宽 1.62）。离并排线最近 1.1m、
     离主人出迎线 1.4m，不挡任何一条既有路线。 */
  porterPost: [2.6, 21.3],
  /* 2026-11-04 老黄："红衣孩童连客人面都没见也没作揖……主人和红衣孩童一起到门口
     迎接"——通报流程（门房入内→对主人作揖→回岗，porterIn/porterOut）整段停用，
     改**门口迎客**：门房与主人同帧出发，小跑穿过月洞门到门外迎客位（客人来路
     右前方 ~1.1m、雄狮 (2.55,23.25) 内侧不挡门洞），客人站定后趋前作揖。 */
  greetBoy: [1.75, 24.05],
  /* ⚠️ 首端必须是 child1 的家（def.spot）：walkback 的"原路倒走"候选要求路线尾点
     （= 首端倒序）对得上家（homePath 的 endTol 校验），否则孩子被兜底瞬移 29m
     （门房迎客位 → 原位，2026-11-04 首跑实测）。
     ⚠️ 2026-11-07：首点原来写死 (1.77,−5.00)，与 DEFS 的 spot 是**两份真值** ——
        spot 一改这里就漂。改成在 riteSendBoys 里现读 spot（见那里的注释）。 */
  porterGreet: [[-0.60, -3.20], ...HOST_GREET_PTS.slice(1, 24), [0, 19.75], [1.2, 21.6], [1.55, 23.3], [1.75, 24.05]],
  /* 旧通报流程（停用留档，回滚用）：
     去岗位：书童位 → 主人出迎线（HOST_GREET_PTS，已逐点验过：台阶/拱桥/廊道）→ 岗位 */
  porterOut: [...HOST_GREET_PTS.slice(1, 24), [2.6, 21.3]],
  /* 通报：岗位 → 出迎线反向（门内空地 → 廊道 → 拱桥 → 堂前），终点在主人前 RITE.bowDist 处现算 */
  porterIn: HOST_GREET_PTS.slice(1, 24).reverse(),
  bowDist: 1.35,          // 作揖距离（要求 1.2–1.5m）
  /* 奉茶书童的候场位：月台西侧（child 原路线里验过的点，绕开西侧水缸） */
  teaSide: [[0.62, -5.10], [0.0, -5.85], [0.45, -6.4], [0.45, -7.25], [-1.75, -7.45], [-2.15, -8.55]],
  /* 端盏入堂：候场位 → 主人进门那条线 → 中开间门 → 两把太师椅之间、椅前 0.60m。
     主左客右：主人椅 (−1.35,−13.6)、客人椅 (+1.35,−13.6)，书童站 x=0 ⇒ 到两人各 1.48m
     （落在作揖距离 1.2–1.5m 之内；人坐着时膝在 x=±1.35 一线，x=0 不碰膝）。 */
  teaIn: [[-0.45, -8.9], [0, -10.3], [0, -13.0]],
  teaBack: [[0, -10.3], [-0.45, -8.9], [-2.15, -8.55]],
  /* 接马：马夫站车夫系马那个已验过的位子（车局部 0.95,1.95 = 右辕马肩外侧），
     水桶放在右辕马口鼻外侧（车局部 1.10,2.50：离马中线 0.70、离他 0.57m，俯身够得着） */
  groomTie: { x: 0.95, z: 1.95 },
  bucket: { x: 1.10, z: 2.50 },
};
/* 礼仪段的子状态（与 VISIT.phase 并行；全关时恒为 'off'，不进任何分支）。
   g = 马夫接马：off → go → rein → tie → bucket → back → done
   b = 门房迎客（2026-11-04）：off → go（小跑去迎客位）→ bow（客人站定后趋前作揖）
       → back（退回迎客位侧）→ done */
const RITE = { g: 'off', gt: 0, home: null, tiePt: null, replanAt: 0, bucketPt: null, bucketY: 0, bucket: null,
               b: 'off', bt: 0 };

/* def / idle 同形（2026-11-26 · 执行效率批）：见 16a makeDefShaper。defExtra = 运行期才写进 def 的键 +
   对弈两人（seatedDefs）独有的键；idleExtra = 对弈两人 idle 独有的键。漏了只会多一个 map（不错值），
   probe/perf-pure-unit.mjs 断言"全员 def / idle 各一个 map"兜底。 */
const DEF_SHAPE = makeDefShaper(DEFS_RAW,
  ['route', 'floorRay', 'followFloor', 'floorMax', 'stepUp', 'pose', 'fixedY', 'dye'],
  ['go', 'headDown', 'placeEvery']);
const DEFS = DEF_SHAPE.all(DEFS_RAW);

function loadActor(def){
  const loader = createGLTFLoaderWithDecoders();
  loader.load(def.url,
    (gltf) => {
      const inner = gltf.scene;
      const holder = new THREE.Group();
      holder.name = 'actor_' + def.id;
      holder.add(inner);

      /* 归一：按包围盒高缩到 def.height，水平居中，脚底 y=0 */
      let bb = new THREE.Box3().setFromObject(inner);
      const sz = bb.getSize(new THREE.Vector3());
      const sc = def.height / Math.max(1e-6, sz.y);
      inner.scale.setScalar(sc);
      inner.updateMatrixWorld(true);
      bb = new THREE.Box3().setFromObject(inner);
      inner.position.set(
        -(bb.min.x + bb.max.x) / 2,
        -bb.min.y,
        -(bb.min.z + bb.max.z) / 2,
      );
      holder.position.set(def.spot.x, (def.fixedY && def.spot.y !== undefined) ? def.spot.y : groundHeight(def.spot.x, def.spot.z), def.spot.z);
      holder.rotation.y = def.spot.yaw;

      inner.traverse((o) => {
        if (!o.isMesh) return;
        o.castShadow = true;
        o.receiveShadow = true;
        o.frustumCulled = false;
        o.userData.noMerge = true;         // 不进 mergeStatics
        if (GLB_SILK_ON && !GLB_SILK_SKIP.has(def.id)){
          o.material = Array.isArray(o.material) ? o.material.map(silkifyGlbMaterial) : silkifyGlbMaterial(o.material);
        }
        if (Array.isArray(o.material)) o.material.forEach(m => { tintMaterial(m, def.tint); dyeMaterial(m, def.dye, def.layerRange); addGlbSilkMask(m); });
        else { tintMaterial(o.material, def.tint); dyeMaterial(o.material, def.dye, def.layerRange); addGlbSilkMask(o.material); }
      });

      const bones = {};
      inner.traverse((o) => { if (o.isBone) bones[o.name] = o; });
      /* ?finery=0 逃生口：去掉夫人金簪/胸花（2026-12-14） */
      if (def.id === 'madam' && !(typeof location !== 'undefined' && /[?&]finery=0\b/.test(location.search || ''))) addMadamFinery(holder, bones);
      if (def.id === 'laborer' || def.id === 'groom'){
        holder.updateMatrixWorld(true);
        repairLaborerSkin(inner);
      }
      const base = {};
      for (const n of ['Hips', 'Spine', 'Chest', 'UpperChest', 'Neck', 'Head',
                       'LeftUpperArm', 'RightUpperArm', 'LeftLowerArm', 'RightLowerArm',
                       'LeftUpperLeg', 'RightUpperLeg', 'LeftLowerLeg', 'RightLowerLeg',
                       'LeftFoot', 'RightFoot',
                       /* 腕与指（抚琴用）：腕骨三轴 + 指节 + 拇指三节。
                          ⚠️ 骨骼不在 base 表里 ⇒ set() 会**静默返回**、画面一动不动
                          （拇指这三节就踩过：探针扫了四档，读数一模一样）。
                          这套骨架只有 食指/中指/拇指 三根，无名指与小指是刚性网格，
                          收不拢 ⇒ 只能靠腕骨滚转 + 拇指内收把整只手读成"收拢"。 */
                       'LeftHand', 'RightHand',
                       'LeftIndexProximal', 'LeftIndexIntermediate', 'LeftMiddleProximal', 'LeftMiddleIntermediate',
                       'RightIndexProximal', 'RightIndexIntermediate', 'RightMiddleProximal', 'RightMiddleIntermediate',
                       'LeftThumbProximal', 'LeftThumbIntermediate', 'LeftThumbDistal',
                       'RightThumbProximal', 'RightThumbIntermediate', 'RightThumbDistal',
                       'Skirt0', 'Skirt1', 'Skirt2', 'Skirt3', 'Skirt4', 'Skirt5',
                       'Skirt0a', 'Skirt1a', 'Skirt2a', 'Skirt3a', 'Skirt4a', 'Skirt5a',
                       'Skirt0b', 'Skirt1b', 'Skirt2b', 'Skirt3b', 'Skirt4b', 'Skirt5b']){
        if (bones[n]) base[n] = bones[n].quaternion.clone();
      }

      /* ── 腕骨基准滚转（2026-10-27 老黄："所有人的手部都是'接反了'"）──────────
         A 姿势的绑定位是**掌心朝下**；垂手只把上臂绕 X 转下来，手掌跟着转过 90°，
         掌心就变成**朝后**（实测 laborer：左掌法线 (-0.7,+0.7,+0.1)），这就是
         "手接反了"。这套骨架没有前臂旋前骨，只能在**腕骨基准**上补一圈绕前臂轴的
         滚转（手骨是下臂的子骨，premultiply 在父空间里 = 绕下臂长轴自转，腕心不动）：
         左 −90°、右 +90° ⇒ 掌心朝大腿（左右各自反号，不是镜像一个数）。
         ⚠️ 基准改在这里而不是各姿势里：身份手（马夫/书童）与所有反解手位共用同一圈，
             否则每加一个动作就要再补一次。 */
      const HAND_ROLL = { Left: -Math.PI / 2, Right: Math.PI / 2 };
      for (const sd of SIDES){
        const n = sd + 'Hand';
        if (!base[n]) continue;
        base[n].premultiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), HAND_ROLL[sd]));
      }

      scene.add(holder);
      if (def.hideUntilVisit) holder.visible = false;   // 条件不满足时不出现（到访导演层开演时打开）
      hideProcedural(def.hidePose, def.spot);
      const r = def.route;
      /* 步幅 ↔ 步长对账：脚摆过的弧长必须等于推进的距离，否则就是"滑步"。
         半径取 Hips 到地面的高度（≈ 髋到踝 + 鞋底），由实测骨骼位置算，
         不写死 —— 文士 1.72 与仕女 1.63 的髋高差 6cm，共用一套振幅就会一个滑一个蹭。 */
      holder.updateMatrixWorld(true);
      /* ── 绑腿（2026-10-27）───────────────────────────────────────────────
         老黄："右脚始终感觉有个拖影"。放大出图（outputs/_diag/pose-qa/guest-feet.png）
         看到的是**一条肉色的小腿**：长袍下摆是一道开衩，迈步到最前时小腿从衩口探出来，
         而生成件的小腿是**裸皮肤**，于是每走一步都有一块浅色跟着那只脚 —— 就是"拖影"。
         做法：给两条小腿各套一段深色圆柱（绑腿/裤脚，明代足夫常见），挂在**小腿骨**上，
         跟着腿走，走到裙摆外也只露出深色布，不再是肉色。
         ⚠️ 半径/长度要按骨骼的**世界缩放**折算回骨骼局部单位（生成件经过归一化缩放），
            否则不同身高的角色绑腿粗细会跟着变。 */
      const wrapMat = getLegWrapMat();
      /* 只给**有裙骨的长袍角色**加：短打角色（马夫/书童）本来就穿着长裤，
         再套一层深色绑腿反而会在裤脚外多出一截。 */
      if (bones.Skirt0 || bones.Skirt0a){
        for (const side of ['Left','Right']){
          const knee = bones[side + 'LowerLeg'], ankle = bones[side + 'Foot'];
          if (!knee || !ankle) continue;
          const kw = knee.getWorldPosition(new THREE.Vector3());
          const aw = ankle.getWorldPosition(new THREE.Vector3());
          const span = aw.clone().sub(kw);
          const len = span.length();
          if (!(len > 0.08)) continue;
          const ws = Math.max(1e-4, knee.getWorldScale(new THREE.Vector3()).x);
          const geo = new THREE.CylinderGeometry(0.075 / ws, 0.058 / ws, (len * 0.92) / ws, 10, 1, true);
          const eq = new THREE.Quaternion();
          knee.getWorldQuaternion(eq).invert();
          const dir = span.clone().normalize().applyQuaternion(eq);       // 骨局部里的"膝→踝"
          const mid = kw.clone().addScaledVector(span, 0.48);
          knee.worldToLocal(mid);
          const wrap = new THREE.Mesh(geo, wrapMat);
          wrap.position.copy(mid);
          wrap.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
          wrap.castShadow = false;                 // 小件，投影贡献≈0；进投射物集合只会撑大阴影盒
          wrap.receiveShadow = true;
          wrap.userData.noMerge = true;
          knee.add(wrap);
        }
      }
      /* 裙骨（有空才收集）：把"世界横向轴"换算到每根骨的局部系一次存好。
         6 根裙骨是绕身体一圈的，直接用局部 X 转会让每片往各自的方向翻；
         用同一根世界横向轴（人物正面 +Z ⇒ 横向 = X）才是"裙摆随走动前后摆"。 */
      const skirt = [];
      for (let i = 0; i < 6; i++){
        const namA = bones['Skirt' + i + 'a'] ? 'Skirt' + i + 'a' : 'Skirt' + i;
        const namB = bones['Skirt' + i + 'b'] ? 'Skirt' + i + 'b' : null;
        const bA = bones[namA];
        if (!bA) continue;
        const qw = new THREE.Quaternion();
        bA.getWorldQuaternion(qw);
        const axis = new THREE.Vector3(1, 0, 0).applyQuaternion(qw.invert()).normalize();
        skirt.push({ a: namA, b: namB, axis, ang: (i * Math.PI) / 3 });
      }
      if (skirt.length) console.log('[actor] ' + def.id + ' 裙骨 x' + skirt.length);
      /* 坐姿要把**髋骨**往下移（不是 holder：holder 原点在地面），所以先记下骨局部系的'下' */
      const hipsBone2 = bones['Hips'];
      const hipsDown = new THREE.Vector3(0, -1, 0);
      if (hipsBone2){
        const qh = new THREE.Quaternion();
        hipsBone2.getWorldQuaternion(qh);
        hipsDown.applyQuaternion(qh.invert()).normalize();
      }
      const hipsRest = hipsBone2 ? hipsBone2.position.clone() : null;
      /* 落点高度：能给的就在 spot 里显式给（月台/台基是浮在地形上的独立网格，
         groundHeight 会让人整个沉进去）；不给才算地形。floorRay 的条目随后还会
         用射线把它校正到真实命中的面。 */
      const gy0 = def.spot.y !== undefined ? def.spot.y : groundHeight(def.spot.x, def.spot.z);
      let hipH = def.height * 0.52;
      const hipsBone = bones['Hips'];
      if (hipsBone){
        const p = new THREE.Vector3();
        hipsBone.getWorldPosition(p);
        hipH = Math.max(0.35, p.y - gy0);
      }
      /* 步幅：默认 STEP_LEN(0.42)；个别角色可覆盖（def.stepLen）。
         ⚠️ 2026-10-25 老黄："客人走在石板路上的时候…脚跑在身体前面"——实测客人的脚在
         身体前后各摆 0.20m，是 0.42 步幅 + 长袍遮腿造成的"脚先到"。把客人的步幅收到
         0.34（脚跟摆动随之变 0.34），步频相应快一点，读起来才是"小步走"。
         amp 与相位必须用**同一个步幅**，否则脚要么拖地要么滑步。 */
      const SL = def.stepLen || STEP_LEN;
      const amp = Math.min(0.34, Math.max(0.14, Math.asin(Math.min(0.6, SL / (2 * hipH)))));
      /* 双脚张开时髋应下沉的量（倒摆几何）：支撑腿与竖直夹 amp 时，髋比竖直腿低 hipH·(1−cos amp）。 */
      const legDrop = hipH * (1 - Math.cos(amp));
      ACTORS.push({
        def, holder, bones, base, phase: def.idle.phase, amp, legDrop, skirt,
        pos: { x: def.spot.x, z: def.spot.z },
        y: gy0,
        yaw: def.spot.yaw,
        target: r ? 1 : 0, waitT: r ? 2.0 : 0,        // 首帧先站 2s 再起步
        /* awaitGuest：先按住不动，由迎客导演层（VISIT）放行 —— 主人不该一开局就
           自己走到门口等两分钟。 */
        walkOff: !!def.awaitGuest,
        step: 0, moveW: 0, moved: 0, stopN: 0,
        hopT: 0, hopDur: 0.62, hopN: 0, hopWait: def.idle.hopEvery ? 3 + det(def.idle.phase) * 6 : 0,
        floorY: null, floorTries: 0, sampleT: 0, floorDone: false,   // 只有 floorRay 的才会去点
        seatY: undefined,        // 入座时脚底钉住的堂内地坪（见 seatOne / gy）
        kneelW: 0, kneelTarget: def.pose === 'kneel' ? 1 : 0,
        sitW: 0, sitTarget: def.pose === 'sit' ? 1 : 0,
        placeT: 0, placeN: 0, placeWait: 1.5 + det(def.idle.phase) * 4,
        teaT: 0, teaN: 0, teaWait: 1.5 + det(def.idle.phase) * 6, sipW: 0, cup: null,
        brushT: 0, brushN: 0, brushWait: 2.5 + det(def.idle.phase + 2.3) * 5, brushW: 0, brush: null,
        /* 马夫杂役状态机（只有 def.chores 的 groom 会推进；其余人恒为 'idle'） */
        chore: 'idle', choreT: 5 + det(def.idle.phase + 1.7) * 6, hayHeld: false, grabT: 0, grabW: 0,
        scrollT: 0, scrollN: 0, scrollPhase: 0, scrollW: 0, scroll: null,
        scrollHold: SCROLL.hold[0] + (SCROLL.hold[1] - SCROLL.hold[0]) * det(def.idle.phase + 4.1),
        hay: null,
        hipsDown, hipsRest,
        /* 2026-10-23 马车版到访：ride = 现在被"车"载着（每帧由导演层写 pos/y/yaw）；
           trip = 上车/下车的一段过渡（从 A 平滑到 B，不含物理）；
           coachW = 车夫握缰权重、tieW = 系马抬手权重（都只动肘/腕，守腰带约束）。 */
        ride: null, trip: null, coachW: 0, tieW: 0, tieTarget: false,
      });
      /* 品茶：盏挂在 holder 上（不挂手骨，理由见 TEA_ARM 注释） */
      const aNew = preshapeActor(ACTORS[ACTORS.length - 1]);   // 后长的键一次铺齐 ⇒ 全员同一隐藏类（见 16a ACTOR_LATE_KEYS）
      if (def.idle.tea) aNew.cup = makeTeaCup(holder);
      if (def.idle.brush) aNew.brush = makeBrush(holder);
      if (def.idle.scroll) aNew.scroll = makeScroll(holder);
      if (def.idle.hay) aNew.hay = makeHayHandful(holder);
      /* ── 贴地软影 + 走动时不投影（2026-10-27）────────────────────────────
         老黄："右脚始终感觉有个拖影"。取证（截图取样）：那块灰影比铺地**暗**
         （86,91,83 vs 109,116,104/138,144,134）⇒ 是影子，不是腿/衣摆。
         根因：阴影图是"只渲一次"的静态图（09-lights 的 shadowMap.autoUpdate=false），
         人一走，影子就留在原地 —— 每走一步都有一块影子拖在脚后。
         规矩与马厩的马同一套：**走动期间不投影、改用贴地软影；停下再烘一次**。
         切换只在"开始走/刚停下"各烘一次（整场景 shadow pass 很贵，不能每帧）。 */
      const blobMat = getActorBlobMat();
      /* ⚠️ 2026-10-27 二次收小（老黄："人物移动时脚底还是有拖影，感觉像穿了雪橇"）：
         0.72×0.52 在低机位下就是一整块深色椭圆，长袍一盖只剩这块"板"。
         改成 0.44×0.30、透明度 0.18 —— 只当"接触暗部"，不再读成影子/雪橇。 */
      const blob = new THREE.Mesh(new THREE.PlaneGeometry(0.44, 0.30), blobMat);
      blob.name = 'actorBlobShadow';
      blob.rotation.x = -Math.PI / 2;
      /* y=0.09：石板路的面在 +0.06 左右，贴 0.02 会被铺地整个盖住（马厩的软影同样取 0.09） */
      blob.position.set(0, 0.09, 0.02);
      blob.renderOrder = 2;
      blob.visible = false;
      blob.raycast = () => {};
      blob.userData.aoSkip = true;
      blob.userData.noMerge = true;
      holder.add(blob);
      aNew.blob = blob;
      aNew.meshes = [];
      inner.traverse((o) => { if (o.isMesh) aNew.meshes.push(o); });
      /* 马夫（车夫 + 常驻马夫，同一件 GLB）换一套号衣：只重染色 + 加皮腰带，不动网格
         （理由与色值见文件上方的 liveryMaterial 注释） */
      if (def.id === 'laborer' || def.id === 'groom'){
        /* 先打"脸/手不染"的顶点掩膜，再套号衣材质（掩膜必须在首次渲染前就绪） */
        markLiverySkin(inner);
        for (const o of aNew.meshes){
          const ms = Array.isArray(o.material) ? o.material : [o.material];
          for (const m of ms) liveryMaterial(m, {
            color: def.livery, meshToHolder: o.userData.livMeshToHolder,
            skinColor: def.skinColor,
          });
        }
        aNew.belt = makeGroomBelt(holder, def.belt);
      }
      aNew.shadowCast = true;
      markCasterBoxDirty();
      renderer.shadowMap.needsUpdate = true;   // 静态阴影图补一次，人物有影子
      settleActor(def, true);
      console.log('[actor] 已接入 ' + def.id + '  hip=' + hipH.toFixed(3) + 'm  amp=' + amp.toFixed(3));
    },
    (e) => { if (e && e.total) HOOKS.reportAssetProgress?.(def.url, e.loaded, e.total); },
    (err) => {
      /* 失败不抛：程序化人物继续用 */
      settleActor(def, false, err);
      console.warn('[actor] ' + def.id + ' 加载失败，保留程序化替身：', err && err.message);
    });
}

/* 石桌对弈的两个人（坐 SEAT_SPOTS 的**对径一对** 0 / 2，与 08-assemble 里
   "i 与 i+2 夹角 180° 才是对弈"同一条口径）。
   ⚠️ **不能写进模块级 DEFS**：SEAT_SPOTS 是 14-props 的 makeStoneTableSet 在
      装配期填的（含 ±7cm 的 jr 抖动），模块求值那一刻还是空数组 ——
      提前读会得到 undefined、两个人静默不出现。所以在这里现算。
   hidePose 'go' + near：把该座位上的程序化对弈者按"最近的那个"换掉
   （同 poseName 有两位，只按名字取第一个会换错人）。 */
function seatedDefs(){
  const out = [];
  /* 2026-10-27：原来的淡紫/淡蓝（0xBBA9C4 / 0xA7B7D2）乘在白模上读作"灰扑扑的粗布"。
     改成两身深色绸衣：靛青 / 松绿（深色才压得住"大户人家"的分量）。 */
  /* 2026-10-28 老黄："肤色、脸、头发、手掌和衣服一个颜色，黑黢黢的"。
     根因：tint 是**乘**在整张 1K 图集上的（tintMaterial 里 m.color）——
     深色 tint（0x3F5A7A/0x4E6B58）把脸、手、头发连同袍子一起压黑。
     修法：tint 只留近白（同 guest 的口径），袍色全部交给 dye —— dye 按
     "袍子蓝色相带"重染，肤色(hue≈0.07)/头发在带外、亮皮肤又被 uDyeVMax 挡住，
     天然不染（laborer 撤染那条注释同源）。 */
  /* 2026-10-28 老黄："对弈两人脸色还是偏黑" ⇒ 与主人同口径，tint 撤到**纯白**；
     袍色仍由 dye 重染（下两行），提白只抬肤色/头发。 */
  [[0, 'go1', 0xFFFFFF], [2, 'go2', 0xFFFFFF]].forEach(([si, id, tint]) => {
    const st = SEAT_SPOTS[si];
    if (!st) return;
    /* 往桌心挪 0.24m：坐在凳子的**最前沿**（真人在石凳上下棋也是这样），
       否则凳心到盘心 0.88m、手臂只有 0.49m，上身坐直之后手落不到盘上。
       ⚠️ 0.24 是"坐直"与"够得到"的折中：再大就坐到凳外（凳面半径 0.21）。 */
    const tb = PROP_SPOTS.stoneTable;
    const dx = tb.x - st.x, dz = tb.z - st.z;
    const dl = Math.hypot(dx, dz) || 1;
    const push = 0.24;
    out.push(DEF_SHAPE.one({
      id,
      url: 'assets/fig-scholar.glb',
      height: 1.72,
      hidePose: 'go',
      tint,
      spot: { x: +(st.x + dx / dl * push).toFixed(4), z: +(st.z + dz / dl * push).toFixed(4),
              y: st.y, yaw: st.yaw },
      /* 2026-10-27 老黄："给两人换成不同的衣服，现在这个衣服太素了"。
         袍子原色是蓝（hue≈0.58 的窄带），按色相带整体重染：一位石青偏绿、一位赭红。
         ⚠️ 2026-10-28 撤深 tint 后底色变亮一档，val 相应收（0.92/1.00），否则两件袍子发飘。 */
      /* ⚠️ 2026-12-04 polish8（老黄"服饰廉价"）：旧值 shift −0.24 把石青推到了 hue 0.34 的**正绿**、
         sat 1.20 ⇒ 截图里是一件荧光绿袍；赭红那位 sat 1.34 也近大红。富户衣料讲"沉"：
         石青取 hue≈0.47（−0.11）、赭红取 hue≈0.99（+0.41），饱和度收到 ~1.0、明度压一档 ——
         仍是两件彩衣（不回到 10-27 的"太素"），但从"戏服"变成"绸缎"。 */
      dye: si === 0
        ? { hue: 0.58, w: 0.13, shift: -0.11, sat: 0.98, val: 0.80 }
        : { hue: 0.58, w: 0.13, shift: 0.41, sat: 1.04, val: 0.82 },
      /* layerRange 删（2026-11-04 同 scholar 口径：碎岛图集上 UV 区间段误伤脸的 UV 岛） */
      pose: 'sit',
      fixedY: true,          // 凳面高度是绝对量，不跟地形
      route: null,
      /* 坐姿的两只手分别在 GO_ARM 里；这里只留下呼吸、低头看盘与"落子"的节奏 */
      idle: { breath: 0.008, head: 0.022, sway: 0.002, phase: si === 0 ? 1.1 : 3.9,
              go: id, headDown: SIT.headDown, placeEvery: [4.5, 9.0] },
    }));
  });
  return out;
}

/* 只在启动时调一次（08-assemble 在建完人物之后调）。
   ⚠️ 这里**只**装 DEFS 里那批：石桌对弈的两个人要等 14-props 的 buildProps
      （SEAT_SPOTS 在 makeStoneTableSet 里填）跑完，见 buildSeatedActors。 */
export function buildActors(){
  if (_built) return;
  _built = true;
  for (const def of DEFS) loadActor(def);
}

/* 石桌对弈的两个人：必须由 08-assemble 在 buildProps + 程序化对弈者建好**之后**调
   （① 座位坐标要真实落位；② 换人靠 hideProcedural 找 figures 里那两个 poseName='go'）。 */
let _seatedBuilt = false;
export function buildSeatedActors(){
  if (_seatedBuilt) return;
  _seatedBuilt = true;
  for (const def of seatedDefs()) loadActor(def);
}

/* 每帧：呼吸 + 缓慢转头/重心。只写骨骼，不碰 root 的 position/rotation。 */
/* 确定性伪随机（不碰全局随机流 —— 铁律 1：装配期多抽一次，其后全园布局整体前移）。
   只用来给"这次停多久"一点变化，不进任何门禁的哈希。 */
function det(i){
  const s = Math.sin(i * 12.9898 + 78.233) * 43758.5453;
  return s - Math.floor(s);
}
const approach = (v, t, d)=> (v < t ? Math.min(t, v + d) : Math.max(t, v - d));

/* ── 给第一人称玩家让行（2026-11-24 · 批次 3）──────────────────────────────────
   步行模式（11a-walk）下相机就是玩家的眼睛，但人物不知道玩家在哪：玩家只要站在到访路线上，
   主人 / 客人就**从相机里穿过去**（人物挂在 scene 而不在 world，走模式的碰撞射线也打不到人）。
   仿真 outputs/_diag/walk-block-20261124.mjs：玩家站 (0,21.2) ⇒ 主人出迎时离相机 0.006m；
   站 (5,19.8) ⇒ 游园时主人 0.07m、客人 0.09m；步行版站开机点旁 (0.6,25.6) ⇒ 客人 0.04m。
   规则：走模式开着、玩家脚下与人物同一层（高差 < YIELD.dy）、人物**下一步**会走进玩家
   YIELD.r 之内且比这一步更近 ⇒ 这一步不走（站住等，moveW 回落）；远离玩家的步子照走
   （玩家从背后追上不挡他）。
   上限 YIELD.max 秒：玩家一直站着不让，人物仍会继续走（演出不能因玩家不动而永远停住；
   8s 足够玩家看清"他在等我"并让开）。走出 YIELD.r 后计时清零，下次再遇到重新让。
   只看 HOOKS.walkState —— 仿真 / 门禁没登记它 ⇒ 恒不让行，基线逐帧不变。 */
const YIELD = { r: 0.75, dy: 1.0, max: 8 };
function walkerPos(){
  const ws = HOOKS.walkState && HOOKS.walkState();
  return ws && ws.active ? camera.position : null;     // 走模式下 camera 就是玩家的眼睛（11a-walk 独占它）
}
/* (x,z)→(nx,nz) 这一步是否撞进玩家；P = walkerPos()，y = 人物脚下高度 */
function stepBlocked(P, y, x, z, nx, nz){
  if (!P || Math.abs(P.y - 1.65 - y) > YIELD.dy) return false;
  const dn = Math.hypot(nx - P.x, nz - P.z);
  return dn < YIELD.r && dn < Math.hypot(x - P.x, z - P.z);
}
/* 本步要不要让：blocked 时累计 holder.yieldT，满 max 后放行；不 blocked 时清零 */
function yieldNow(o, blocked, dt){
  if (!blocked){ o.yieldT = 0; return false; }
  o.yieldT = (o.yieldT || 0) + dt;
  return o.yieldT <= YIELD.max;
}

/* 走路：多航点 + 两种收尾（2026-10-23 为"客人到访"扩的）。
   - mode 缺省 = 'pingpong'：到端点停 dwell 后掉头（十几位原有角色都是这个行为，逐字不变）
   - mode = 'once'：沿航点一路走到底，到终点置 `a.arrived = true` 并停下（给导演层判断用）
   ⚠️ 两点时仍走老的 `1 - target` 分支，保证"仕女/书童"这类既有路线一位不差。
   ⚠️ 转身是"站住转"（|Δyaw| > TURN_GATE 时不平移），不是边走边拧 ——
      真实的人转身时脚是原地倒步，边走边转在长袍上会看出膝盖朝侧面。 */
/* 跟随（丫鬟随夫人，2026-12-02）：目标点 = 主人身后 back、右侧 side（按主人朝向）。
   离目标 >0.18m 就走过去（速度随距离加，最多主人步速的 1.3 倍）；到位后站住、慢慢转向主人的朝向
   ——主人停下赏花时，丫鬟也停在她右后方，一起看同一处。主人隐藏时丫鬟同隐（可见性同一套门控）。
   走法与 tickRoute 同口径：大角度先原地转身，再边走边修正，步态相位按走过的距离推进。 */
function tickFollow(a, dt){
  const L = actorRef(a.def.follow.id);
  a.moved = 0;
  if (!L){ a.moveW = approach(a.moveW, 0, dt / 0.45); return; }
  const fx = Math.sin(L.yaw), fz = Math.cos(L.yaw);          // 主人朝向（yaw = atan2(dx,dz)）
  const rx = -fz, rz = fx;                                    // 主人右手方向
  const { back, side } = a.def.follow;
  const tx = L.pos.x - fx * back + rx * side, tz = L.pos.z - fz * back + rz * side;
  const dx = tx - a.pos.x, dz = tz - a.pos.z, dist = Math.hypot(dx, dz);
  /* 隐藏中（时段外）直接贴到目标点：再出现时不会从远处"滑"过来 */
  if (!a.holder.visible){ a.pos.x = tx; a.pos.z = tz; a.yaw = L.yaw; a.moveW = 0; return; }
  if (dist < 0.18){
    a.moveW = approach(a.moveW, 0, dt / 0.45);
    turnToward(a, L.yaw, dt);
    return;
  }
  let dy = Math.atan2(dx, dz) - a.yaw;
  while (dy > Math.PI) dy -= Math.PI * 2;
  while (dy < -Math.PI) dy += Math.PI * 2;
  const dTurn = GAIT.turn * dt;
  if (Math.abs(dy) > TURN_GATE){
    a.yaw += dy > 0 ? dTurn : -dTurn;
    a.step += dt * 0.17;
    a.moveW = approach(a.moveW, 0.32, dt / 0.3);
    return;
  }
  a.yaw += Math.max(-dTurn, Math.min(dTurn, dy));
  const base = (L.def.route ? L.def.route.speed : 0.9);
  const v = Math.min(base * 1.3, Math.max(base * 0.6, dist * 1.2)) * (1 - 0.5 * (Math.abs(dy) / TURN_GATE));
  const k = Math.min(1, (v * dt) / dist);
  a.pos.x += dx * k; a.pos.z += dz * k;
  a.moved = v * dt;
  a.step += a.moved;
  a.moveW = approach(a.moveW, 1, dt / 0.40);
}
/* ══ 花圃秋千：夫人携丫鬟赏花后荡秋千（2026-12-11 · polish19 · 老黄）══════════════════════
   架子在 15g-swing.js（位置与取景理由见其文件头）。这里只管"人"：
     off   —— 照常赏花。夫人在赏花路线第 5 站 [40.35,−12.9] 驻足时，若冷却已到 ⇒ go；
     go    —— 两人各自走到坐板东侧 0.62m 的站位（坐位 z 各 ±0.30），转身面朝东（背对坐板）；
     mount —— 1.2s 退坐上板（startTrip 纯插值，sitTarget=1 同步缓落）；
     swing —— 摆角 θ = A(t)·sin(ωt)，ω = √(g/绳长)（单摆，周期 ≈3.0s）。A 在 5s 内荡起到 0.40rad（23°），
              荡 SWING_RIDE 秒，再用 7s 收住；人随坐板走（ride 通道写 pos/y/yaw + 绕 z 的倾角）；
     dismount —— 摆停后 1.2s 起身回站位，放回原路线（夫人从第 5 站接着走，丫鬟恢复跟随）。
   坐姿：SWING_SIT（SIT 的腿/裙参数 + 端坐 lean）。全程不投影（ride 通道本就算"在动"）。
   ⚠️ 启用条件：HOOKS.swingSpec 存在（15g 已装配、?swing=0 未关）且不在 node 仿真里 ——
      probe/_actor-sim 不装配 15g ⇒ 导演层恒 off，重播基线逐帧不变；webdriver 下默认也关
      （画面门禁不受"夫人此刻在不在秋千上"影响），?swing=1 强开。
   ⚠️ 中途夫人被时辰门控收起（不可见）⇒ 立即复位：下板、回站位、摆角归零。 */
const SWING_SIT = Object.assign({}, SIT, { lean: 0.10, headDown: 0.05, skirtLen: 0.95, lift: 0.40 });
/* 秋千短坐姿把前襟掀到大腿上方，露出黑色内裤腿；降低前襟抬起量，让外袍继续盖住腿。 */
const SWING_SEAT_CLEARANCE = 0.09;
const SWING_AMP = 0.40, SWING_RIDE = 26, SWING_UP = 5, SWING_DOWN = 7, SWING_STOP = [40.35, -12.9];
const SWING_COOL = [95, 160];
const SWING_DIR_ON = (() => {
  try {
    const m = /[?&]swing=([01])\b/.exec(location.search);
    if (m) return m[1] === '1';
    if (typeof globalThis.process !== 'undefined' && globalThis.process.versions && globalThis.process.versions.node) return false;
    return !navigator.webdriver;
  } catch { return false; }
})();
const SWG = { st: 'off', t: 0, cool: 40, theta: 0, n: 0, riding: false, at: [0, 0] };   // at[i]：go 相位就位度（0 走 / 1 转身 / 2 就位）
const SWING_FACE = Math.PI / 2;            // 面朝 +x（yaw = atan2(dx, dz)）
function swingSpot(i){
  const S = HOOKS.swingSpec;
  return { x: S.x + 0.62, z: S.z + S.seat[i] };
}
/* 坐在板上第 i 位时（摆角 θ）人物原点（脚底）的世界位姿：
   原点相对转轴的局部偏移 = (0, 板面 − 坐着时髋离脚底的高 + 骨盆坐板余量, seat[i])，再绕 z 转 θ。
   髋高 hipH 由步态几何反推（legDrop = hipH·(1−cos amp)，见 loadActor），不另存字段。 */
function swingPose(a, i, theta){
  const S = HOOKS.swingSpec;
  const hipH = a.legDrop > 1e-6 ? a.legDrop / (1 - Math.cos(a.amp)) : a.def.height * 0.52;
  const ly = S.boardTop - (hipH - SWING_SIT.drop - SWING_SEAT_CLEARANCE);
  const c = Math.cos(theta), sn = Math.sin(theta);
  return { x: S.x - ly * sn, y: S.pivotY + ly * c, z: S.z + S.seat[i], yaw: SWING_FACE, tilt: theta };
}
function swingWalk(a, tx, tz, dt){
  const dx = tx - a.pos.x, dz = tz - a.pos.z, dist = Math.hypot(dx, dz);
  a.moved = 0;
  if (dist < 0.04){
    a.moveW = approach(a.moveW, 0, dt / 0.45);
    return Math.abs(angDiff(SWING_FACE, a.yaw)) < 0.06 ? 2 : (turnToward(a, SWING_FACE, dt), 1);
  }
  let dy = angDiff(Math.atan2(dx, dz), a.yaw);
  const dTurn = GAIT.turn * dt;
  if (Math.abs(dy) > TURN_GATE){
    a.yaw += dy > 0 ? dTurn : -dTurn;
    a.step += dt * 0.17;
    a.moveW = approach(a.moveW, 0.32, dt / 0.3);
    return 0;
  }
  a.yaw += Math.max(-dTurn, Math.min(dTurn, dy));
  const v = 0.46 * WALK_K * (1 - 0.5 * (Math.abs(dy) / TURN_GATE));
  const k = Math.min(1, (v * dt) / dist);
  a.pos.x += dx * k; a.pos.z += dz * k;
  a.moved = v * dt; a.step += a.moved;
  a.moveW = approach(a.moveW, 1, dt / 0.40);
  return 0;
}
/* tickRoute 入口调用：go 相位里两人的走路由这里接管（返回 true = 本帧已处理） */
function swingOwns(a, dt){
  if (SWG.st !== 'go') return false;
  const i = a.def.id === 'madam' ? 0 : a.def.id === 'maid' ? 1 : -1;
  if (i < 0) return false;
  const sp = swingSpot(i);
  SWG.at[i] = swingWalk(a, sp.x, sp.z, dt);
  return true;
}
function swingReset(M, D){
  for (const [a, i] of [[M, 0], [D, 1]]){
    if (!a) continue;
    a.ride = null; a.trip = null; a.sitTarget = 0; a.sitW = 0;
    if (SWG.st !== 'off' && SWG.st !== 'go'){ const sp = swingSpot(i); a.pos.x = sp.x; a.pos.z = sp.z; }
    a.holder.rotation.z = 0;
  }
  SWG.st = 'off'; SWG.t = 0; SWG.theta = 0; SWG.riding = false;
  SWG.cool = SWING_COOL[0] + (SWING_COOL[1] - SWING_COOL[0]) * det(SWG.n++ + 7.7);
  if (HOOKS.setSwingAngle) HOOKS.setSwingAngle(0);
}
function tickSwingDirector(dt){
  if (!SWING_DIR_ON || !HOOKS.swingSpec) return;
  const M = actorRef('madam'), D = actorRef('maid');
  if (!M || !D) return;
  if (!M.holder.visible){ if (SWG.st !== 'off') swingReset(M, D); else if (HOOKS.setSwingAngle) HOOKS.setSwingAngle(0); return; }
  SWG.t += dt;
  if (SWG.st === 'off'){
    SWG.cool -= dt;
    /* 无人时绳板随风极轻地晃（±0.025rad），一眼看得出是吊着的 */
    if (HOOKS.setSwingAngle) HOOKS.setSwingAngle(0.025 * Math.sin(_t * 0.9) * Math.sin(_t * 0.23));
    if (SWG.cool <= 0 && M.waitT > 0.5 && Math.hypot(M.pos.x - SWING_STOP[0], M.pos.z - SWING_STOP[1]) < 0.12){
      SWG.st = 'go'; SWG.t = 0; SWG.at[0] = 0; SWG.at[1] = 0;
      M.holder.rotation.order = 'ZYX'; D.holder.rotation.order = 'ZYX';
    }
    return;
  }
  if (SWG.st === 'go'){
    if (HOOKS.setSwingAngle) HOOKS.setSwingAngle(0);
    if (SWG.t > 40){ swingReset(M, D); return; }           // 兜底：40s 还没就位（被玩家挡住等）就放弃
    if (SWG.at[0] === 2 && SWG.at[1] === 2){
      SWG.st = 'mount'; SWG.t = 0; SWG.riding = true;
      for (const [a, i] of [[M, 0], [D, 1]]){
        const q = swingPose(a, i, 0);
        a.sitTarget = 1;
        startTrip(a, q, 1.2, null);
      }
    }
    return;
  }
  if (SWG.st === 'mount'){
    if (!M.trip && !D.trip){ SWG.st = 'swing'; SWG.t = 0; }
    else return;
  }
  if (SWG.st === 'swing'){
    const t = SWG.t, T1 = SWING_UP + SWING_RIDE;
    const A = SWING_AMP * (t < SWING_UP ? ease01(t / SWING_UP) : t < T1 ? 1 : 1 - ease01((t - T1) / SWING_DOWN));
    const w = Math.sqrt(9.8 / HOOKS.swingSpec.rope);
    SWG.theta = A * Math.sin(w * t);
    HOOKS.setSwingAngle(SWG.theta);
    for (const [a, i] of [[M, 0], [D, 1]]){
      const q = swingPose(a, i, SWG.theta);
      a.ride = q; a.pos.x = q.x; a.pos.z = q.z; a.y = q.y; a.yaw = q.yaw;
      a.moveW = 0; a.moved = 0; a.sitTarget = 1;
    }
    /* 收住后等到摆角过零附近再起身（不在半空下板） */
    if (t > T1 + SWING_DOWN && Math.abs(SWG.theta) < 0.01){
      SWG.st = 'dismount'; SWG.t = 0;
      HOOKS.setSwingAngle(0);
      for (const [a, i] of [[M, 0], [D, 1]]){
        const sp = swingSpot(i);
        a.sitTarget = 0; a.holder.rotation.z = 0;
        startTrip(a, { x: sp.x, y: groundHeight(sp.x, sp.z), z: sp.z, yaw: SWING_FACE }, 1.2, null);
      }
    }
    return;
  }
  if (SWG.st === 'dismount' && !M.trip && !D.trip && M.sitW < 0.02 && D.sitW < 0.02){
    SWG.riding = false;
    M.waitT = 1.5;                         // 回第 5 站（target 未变）接着往牡丹台走
    swingReset(M, D);
  }
}

function tickRoute(a, dt){
  /* 并排段由导演层按弧长直接摆位（见 tickVisit 的 pair 相）——
     这里必须**整个让开**：tickRoute 是会写 moveW 的，两边都写就会一直打架。
     被马车载着 / 上下车过渡中同理：位置由 tickCarriage / trip 通道写。 */
  if (a.pairDrive) return;
  if (a.ride || a.trip){
    a.moved = 0;
    a.moveW = approach(a.moveW, 0, dt / 0.45);
    return;
  }
  if (swingOwns(a, dt)) return;
  if (a.def.follow){ tickFollow(a, dt); return; }
  const r = a.def.route;
  a.moved = 0;
  if (!r || a.walkOff || a.arrived){
    a.moveW = approach(a.moveW, 0, dt / 0.45);
    /* 到岗转身（2026-11-03 老黄"绿衣孩童在门口面朝东"）：giveRoute 的 faceAfter
       给"到岗后该面朝哪"——差役站在岗上背对主客/面朝墙，读作失礼。转到位即停。 */
    if (a.arrived && a.faceTo !== undefined) turnToward(a, a.faceTo, dt);
    return;
  }
  if (a.waitT > 0){
    a.waitT -= dt;
    a.moveW = approach(a.moveW, 0, dt / 0.45);
    return;
  }
  const last = r.pts.length - 1;
  const t = r.pts[a.target];
  const dx = t[0] - a.pos.x, dz = t[1] - a.pos.z;
  const dist = Math.hypot(dx, dz);
  if (dist < 0.05){
    if (r.mode === 'once' && a.target >= last){
      a.arrived = true;
      a.sampleT = 0;                 // 到站补采一次脚下踏面，别带着"上一格"的高度站住
      a.moveW = approach(a.moveW, 0, dt / 0.45);
      return;
    }
    if (r.pts.length === 2){
      a.target = 1 - a.target;
    } else if (r.mode === 'once'){
      a.target++;
    } else {
      /* 多航点往复：端点处翻向，中间点按当前方向继续 */
      if (a.target >= last) a.dir = -1;
      else if (a.target <= 0) a.dir = 1;
      a.target += (a.dir || 1);
    }
    a.waitT = r.pause[0] + (r.pause[1] - r.pause[0]) * det(a.stopN++);
    a.moveW = approach(a.moveW, 0, dt / 0.45);
    return;
  }
  let dy = Math.atan2(dx, dz) - a.yaw;
  while (dy > Math.PI) dy -= Math.PI * 2;
  while (dy < -Math.PI) dy += Math.PI * 2;
  const dTurn = GAIT.turn * dt;
  if (Math.abs(dy) > TURN_GATE){
    a.yaw += dy > 0 ? dTurn : -dTurn;
    a.step += dt * 0.17;                       // 原地倒步：让脚小碎步跟上
    a.moveW = approach(a.moveW, 0.32, dt / 0.3);
    return;
  }
  a.yaw += Math.max(-dTurn, Math.min(dTurn, dy));
  const v = r.speed * (1 - 0.5 * (Math.abs(dy) / TURN_GATE));
  const k = Math.min(1, (v * dt) / dist);
  const WP = walkerPos();
  if (WP && yieldNow(a, stepBlocked(WP, a.y, a.pos.x, a.pos.z, a.pos.x + dx * k, a.pos.z + dz * k), dt)){
    a.moveW = approach(a.moveW, 0, dt / 0.45);      // 给玩家让行：站住等（见 YIELD）
    return;
  }
  if (a.def.id === 'groom' && a.def.chores){
    /* 路线计算后车马还会动；每步再验当前位置，前方被占用就停下并重新规划。 */
    const caps = allHorseCapsules(null), cars = groomCars(), target = groomHorse();
    const nx = a.pos.x + dx * k, nz = a.pos.z + dz * k;
    if (groomOccupied(nx, nz, caps, cars, target) && !groomOccupied(a.pos.x, a.pos.z, caps, cars, target)){
      a.def.route = null; a.walkOff = true; a.arrived = false; a._goalKey = null; a._replanT = 1.3;
      a.moveW = approach(a.moveW, 0, dt / 0.45);
      return;
    }
  }
  a.pos.x += dx * k; a.pos.z += dz * k;
  a.moved = v * dt;
  a.step += a.moved;
  a.moveW = approach(a.moveW, 1, dt / 0.40);
}

/* ── 迎客导演层 ─────────────────────────────────────────────────────────────
   见 VISIT 的注释。这里只写 a.yaw（tickRoute 在 arrived/walkOff 时早退、不碰 yaw，
   所以两者不打架），以及 bowW —— 姿态块在同一帧里读它。 */
function actorRef(id){ for (const a of ACTORS) if (a.def.id === id) return a; return null; }

/* 站住转（不平移，同 tickRoute 的口径）。返回**转之前**的剩余角差。 */
function turnToward(a, yawTo, dt){
  let dy = yawTo - a.yaw;
  while (dy > Math.PI) dy -= Math.PI * 2;
  while (dy < -Math.PI) dy += Math.PI * 2;
  const d = GAIT.turn * dt;
  a.yaw += Math.abs(dy) <= d ? dy : (dy > 0 ? d : -d);
  return Math.abs(dy);
}
const yawToOther = (a, b) => Math.atan2(b.pos.x - a.pos.x, b.pos.z - a.pos.z);

/* 把一条航点线按**自身法线**平移 lat 米（lat>0 = 行进方向右手侧）。
   取前后相邻点算切线 ⇒ 弯道上的偏移线仍是"等距线"，两人不会在转角处并到一起。
   端点段只有单侧相邻点，直接用该段切线（航点线本身就是直的，够用）。 */
function offsetPath(pts, lat){
  const out = [];
  for (let i = 0; i < pts.length; i++){
    const p = pts[i];
    const q = pts[Math.min(i + 1, pts.length - 1)];
    const o = pts[Math.max(i - 1, 0)];
    let dx = q[0] - o[0], dz = q[1] - o[1];
    const L = Math.hypot(dx, dz) || 1;
    dx /= L; dz /= L;
    out.push([p[0] - dz * lat, p[1] + dx * lat]);   // 法线 = (−dz, dx)
  }
  return out;
}

/* 并排线的参数化表（弧长 → 点 / 法线 / 切线朝向）。
   为什么 S3 不走 tickRoute 的"逐航点追"：两个人各追各的点，转角的 TURN_GATE 停顿
   与外线更长这两件事会累积成纵向错位（实测间距从 0.9m 漂到 2.8m，"并排"变成"领路"）。
   改成**同一条弧长 s 驱动两个人**：s 相同 ⇒ 永远并肩，间距恒等于 2×gap。 */
function pathTable(pts){
  const cum = [0];
  for (let i = 1; i < pts.length; i++)
    cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  return { pts, cum, total: cum[cum.length - 1] };
}
function pathAt(P, s){
  s = Math.max(0, Math.min(P.total, s));
  let i = 1;
  while (i < P.cum.length - 1 && P.cum[i] < s) i++;
  const a = P.pts[i - 1], b = P.pts[i];
  const L = (P.cum[i] - P.cum[i - 1]) || 1;
  const u = (s - P.cum[i - 1]) / L;
  const dx = (b[0] - a[0]) / L, dz = (b[1] - a[1]) / L;
  return { x: a[0] + (b[0] - a[0]) * u, z: a[1] + (b[1] - a[1]) * u,
           nx: -dz, nz: dx, yaw: Math.atan2(dx, dz) };
}
const angDiff = (to, from) => {
  let d = to - from;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
};

/* 并肩偏移在转角附近渐变方向：路径中心仍走原线，两人的间距仍为 2×gap。 */
function pairPointAt(P, s){
  const q = pathAt(P, s);
  for (let i = 1; i < P.pts.length - 1; i++){
    const l0 = P.cum[i] - P.cum[i - 1], l1 = P.cum[i + 1] - P.cum[i];
    const span = Math.min(0.6, l0 / 2, l1 / 2);
    if (span <= 1e-6 || Math.abs(s - P.cum[i]) > span) continue;
    const p = P.pts[i - 1], c = P.pts[i], n = P.pts[i + 1];
    const a0 = Math.atan2((c[0] - p[0]) / l0, -(c[1] - p[1]) / l0);
    const a1 = Math.atan2((n[0] - c[0]) / l1, -(n[1] - c[1]) / l1);
    const u = ease01((s - (P.cum[i] - span)) / (2 * span));
    const a = a0 + angDiff(a1, a0) * u;
    q.nx = Math.cos(a); q.nz = Math.sin(a);
    break;
  }
  return q;
}

/* 给一位演员**换一条新路线**（导演层用）。
   ⚠️ 必须一起复位 arrived / target / walkOff / waitT —— 少一个就会出现
      "到了新路线的起点却永远站着"（tickRoute 见 arrived 直接早退）。
   ⚠️ floorMax 也要跟着路走：客人原本只走地面（1.20），并排要过 2.10m 的拱桥。 */
function giveRoute(a, pts, speed, waitT, floorMax, faceAfter){
  a.def.route = { pts, speed, pause: [0, 0], mode: 'once' };
  /* ⚠️ 2026-11-09 老黄："奉茶童子在送茶完毕和送客阶段站姿朝向不对"。
     真因：faceAfter 以前只写进 route.faceAfter，而 tickRoute 到岗转身读的是
     **a.faceTo** —— 两个名字，全项目没有任何一处把前者搬到后者，
     所以每次传进来的"到岗朝东"其实一次都没生效，他停在了走路的末朝向。
     （这正是 2026-11-03 那条"绿衣孩童在门口面朝东"没治好的原因。）
     修法：直接写 a.faceTo，route 里不再留一份死字段。 */
  a.faceTo = faceAfter;          // undefined = 到岗不转身（保持走上来的朝向）
  a.target = pts.length > 1 ? 1 : 0;
  a.arrived = false;
  a.walkOff = false;
  a.waitT = waitT;
  a.sampleT = 0;
  if (floorMax !== undefined){ a.def.floorMax = floorMax; a.def.followFloor = true; }
}

/* S4/S5 复用：单个人物的"转身 → 退半步 → 落座"，返回"是否已坐稳"。
   从 'seat' 相位里原样提出（S5 送客后主人要坐回同一把椅子）——
   两处各写一份迟早分家（本项目"两处公式不一致"的 bug 出过 41.7rad/s 那次）。 */
function seatOne(a, sxy, dt){
  /* ① 先转成"背对椅子"（椅子朝 +z ⇒ 人朝 +z、椅子在身后 / −z） */
  const e = angDiff(SEAT.yaw, a.yaw);
  if (Math.abs(e) > 0.10){
    const d = GAIT.turn * dt;
    a.yaw += Math.abs(e) <= d ? e : (e > 0 ? d : -d);
    a.moved = 0;
    a.step += dt * 0.17;
    a.moveW = approach(a.moveW, 0.28, dt / 0.3);
    return false;
  }
  const dx = sxy[0] - a.pos.x, dz = sxy[1] - a.pos.z;
  const dist = Math.hypot(dx, dz);
  if (dist > 0.02){
    const k = Math.min(1, (0.55 * dt) / dist);
    a.pos.x += dx * k; a.pos.z += dz * k;      // 退半步：不迈步，只往后退
    a.moved = 0;
    a.moveW = approach(a.moveW, 0, dt / 0.3);
  }
  /* ② 离座面 0.22m 以内才开始落座（sitW 自己 2.2/s 缓动 ≈0.45s）。
     同时把脚底高度钉回**堂内地坪**：floorRay 在椅心向上取最高面会命中椅面 1.755，
     不钉住的话整副人物是"站在椅子上再坐"，屁股/脚都悬空（2026-10-29 截图）。 */
  if (dist < 0.22){
    a.sitTarget = 1;
    a.seatY = SEAT.floor;
    a.floorY = SEAT.floor;      // 报告/兜底也保持地坪，不再显示椅面 1.755
  }
  return a.sitW >= 0.98 && dist < 0.06;
}

/* S3/S5 复用：并排段的驱动（同一条弧长 s 驱动两个人，位置 = 中心线 ± 法线×lat）。
   S3 'pair'（门→堂）与 S5 'epair'（堂→门）共用；latH/latG 由调用方给
   （S5 的偏移号与 S3 相反，理由见 ESCORT 注释）。 */
function drivePair(v, host, guest, P, latH, latG, dt, onDone){
  const eh = angDiff(pathAt(P, v.s).yaw, host.yaw);
  const eg = angDiff(pathAt(P, v.s).yaw, guest.yaw);
  /* 转角处两人**一起站住转**（同一条切线 ⇒ 同时转完、转完仍并肩），
     s 这时不推进 —— 若各转各的，先转完那个会先走出去，队形立刻散掉。 */
  if (Math.abs(eh) > 0.12 || Math.abs(eg) > 0.12){
    for (const [a, e] of [[host, eh], [guest, eg]]){
      const d = GAIT.turn * dt;
      a.yaw += Math.abs(e) <= d ? e : (e > 0 ? d : -d);
      a.step += dt * 0.17;                       // 原地倒步
      a.moveW = approach(a.moveW, 0.32, dt / 0.3);
      a.moved = 0;
    }
    return;
  }
  /* 让行（见 YIELD）：两人任一下一步撞进玩家 ⇒ 弧长不推进，两人一起站住（队形不散） */
  const WP = walkerPos();
  if (WP){
    const s1 = Math.min(P.total, v.s + PAIR.speed * dt), q1 = pairPointAt(P, s1);
    let hit = false;
    for (const [a, lat] of [[host, latH], [guest, latG]])
      hit = hit || stepBlocked(WP, a.y, a.pos.x, a.pos.z, q1.x + q1.nx * lat, q1.z + q1.nz * lat);
    if (yieldNow(v, hit, dt)){
      for (const a of [host, guest]){ a.moved = 0; a.moveW = approach(a.moveW, 0, dt / 0.45); }
      return;
    }
  }
  v.s = Math.min(P.total, v.s + PAIR.speed * dt);
  const q = pairPointAt(P, v.s);
  for (const [a, lat] of [[host, latH], [guest, latG]]){
    a.pos.x = q.x + q.nx * lat;
    a.pos.z = q.z + q.nz * lat;
    const e = angDiff(q.yaw, a.yaw);
    const d = GAIT.turn * dt;
    a.yaw += Math.abs(e) <= d ? e : (e > 0 ? d : -d);
    a.moved = PAIR.speed * dt;
    a.step += a.moved;
    a.moveW = approach(a.moveW, 1, dt / 0.40);
  }
  if (v.s >= P.total - 1e-6){
    for (const a of [host, guest]){ a.arrived = true; a.pairDrive = false; a.moveW = 0; }
    onDone();
  }
}

/* ── 马车到访 · 条件与摆位工具（2026-10-23）──────────────────────────────────
   条件：白昼（老黄："时辰只是白天（上午、正午和下午）"）+ 不下雨不下雪。
   天气切换有 2.8s 过渡：既检查目标天气，也检查当前雨雪量，避免雨刚开始或刚停时误开演。 */
function visitWeatherOK(){
  const ENV = ENV_REF.env;              // 延迟绑定，见文件头 import 处
  /* 12-env 还没发布 ⇒ 条件不满足（不猜）。但**必须喊一声**：这个槽没填的话，
     整场到访会静默地永远停在 idle，画面上什么都不报（2026-10-24 就是靠新门禁抓到的）。 */
  if (!ENV){
    if (!_envRefWarned){ _envRefWarned = true; console.warn('[visit] ENV_REF.env 未发布（12-env 没注入）⇒ 到访不会开始'); }
    return false;
  }
  const h = ENV.hour;
  if (!(h >= 7.0 && h <= 18.0) || !Number.isFinite(ENV.doy)) return false;
  const { sunrise, sunset } = sunTimes(ENV.doy);
  if (h < sunrise || h > sunset) return false;  // 保留原定时段，并排除当地日出前、日落后
  const w = ENV.weather;
  if (w === 'storm' || w === 'snow' || w === 'thunder' || w === 'drizzle') return false;
  const c = ENV.cur;
  if (c && ((c.rainAmount || 0) > 0.05 || (c.snowAmount || 0) > 0.05)) return false;
  /* 积雪读**余韵后的有效值**（2026-11-24 · 批次 3）：批次 2 起雪停后积雪不再 3 秒跳光，
     而是 ENV.linger 慢慢化（屋顶 / 石面 snowF 3 分钟、地面 snowG 8 分钟；流转按 1.5 / 4 游戏小时）。
     旧判据只看预设直出的 c.snowCover ⇒ 银装素裹 → 晴，3 秒后 snowCover 已是 0，
     满园还白着客人就坐车来了（仿真：snowCover 0、linger.snowG 0.9 时旧判据放行）。
     规则：石面化净（snowF ≤ 0.05：客人、马车、主客走的都是石板路 / 台阶 / 桥面）
           且 地面化过半（snowG ≤ 0.5：草地还有残雪无妨，"雪后访友"本是雅事，但不在大雪刚停时）。
     从满雪静看：石面 180s 化净、地面 240s 过半 ⇒ 雪停约 4 分钟后才会开演；流转里约 2 游戏小时。
     有效值 = max(预设直出, 余韵水位)，与 12a lingerEff 同式（这里内联：12a 的依赖面比本模块大，
     而判据只需要两个数）。ENV.linger 缺省（仿真桩 / 12-env 旧版）⇒ 退化为原判据。 */
  const L = ENV.linger, s0 = c ? (c.snowCover || 0) : 0;
  const snowFast = Math.max(s0, L ? (L.snowF || 0) : 0), snowGround = Math.max(s0, L ? (L.snowG || 0) : 0);
  if (snowFast > VISIT_SNOW.fast || snowGround > VISIT_SNOW.ground) return false;
  return true;
}
/* 到访的残雪门槛（见 visitWeatherOK）：石面要化净、地面化过半 */
const VISIT_SNOW = { fast: 0.05, ground: 0.5 };

/* 车局部点 → 世界（车的 +z 是车头方向） */
function carPoint(P, lx, lz){
  const c = Math.cos(P.yaw), s = Math.sin(P.yaw);
  return { x: P.x + lx * c + lz * s, z: P.z - lx * s + lz * c };
}
function carSeat(P, local){
  const q = carPoint(P, local.x, local.z);
  return { x: q.x, y: P.y + (local.y || 0), z: q.z, yaw: P.yaw };
}
/* 让人物"坐在车上/站在车夫位"：之后每帧由 tickCarriage 重写 ride（车动人也动）。 */
function setRide(a, P, local, sit){
  const q = carSeat(P, local);
  a.ride = q;
  a.pos.x = q.x; a.pos.z = q.z; a.y = q.y; a.yaw = q.yaw;
  a.arrived = false; a.walkOff = true; a.moveW = 0; a.moved = 0;
  a.sitTarget = sit ? 1 : 0;
}
/* 上车/下车的一段过渡（纯插值，不迈步） */
function startTrip(a, to, dur, onDone){
  a.ride = null;
  a.trip = { t: 0, dur, from: { x: a.pos.x, y: a.y, z: a.pos.z, yaw: a.yaw },
             to: { x: to.x, y: to.y, z: to.z, yaw: to.yaw === undefined ? a.yaw : to.yaw },
             onDone: onDone || null };
}

/* ══ 马夫的作业对象：院场里那匹**会走的白马**（2026-10-29 老黄）══════════════════
   "马夫喂马和刷毛还是会从马的身体中间穿过（穿模），你要设计一条线路让马夫正常行走，
    为了方便，你就让马夫去喂马厩最左边那匹白色的马，刷毛也刷这匹白色的马，但是这匹
    白马会左右（前后）移动，你要注意算法。"
   实测（outputs/_diag/meas-2026-10-29、stable2-2026-10-29）：
     · 这匹马 = HORSE_LIFE 里唯一带 gait 的一匹（role 'graze'，Camargue 白马），
       lane 0.75 ⇒ 沿自身朝向前后走 0~0.75m；
     · 马体现在世界 (36.0, 1.9)、朝 +x；马体长 1.9m（尾 −0.95 → 鼻端 +0.95）、
       最宽处半宽 0.295（按 z 切片的顶点剖面量的）。
   ⇒ 三条算法：
     ① 站位/朝向一律按**马此刻的世界位姿**现算（group.position 是马厩组的局部坐标，
        不能直接当世界坐标用）；
     ② 走线用胶囊避让：路线若从马体 1.9×0.42 的胶囊里穿过，就在旁边插一个绕行点；
     ③ 人在马边上就把马按住（holdHorse）—— 现实里人贴着马刷毛马不会走开，而且不按住
        的话马一迈步，按旧坐标算的站位立刻变成"站在马身里"（这就是老黄看到的穿模）。 */
const HORSE_CAP = { half: 0.95, rad: 0.42 };
const GROOM_H = { horse: null, held: false };
function groomHorse(){
  if (GROOM_H.horse && GROOM_H.horse.group) return GROOM_H.horse;
  try {
    const l = horseLifeDebug();
    GROOM_H.horse = (l || []).find(h => h && h.gait && h.group) || null;
  } catch (e){ GROOM_H.horse = null; }
  return GROOM_H.horse;
}
const _hq = new THREE.Quaternion(), _hv = new THREE.Vector3(), _hf = new THREE.Vector3();
const _hPose = { x: 0, y: 0, z: 0, fx: 0, fz: 1 };
function horsePose(h){
  const g = h.group;
  g.getWorldPosition(_hv);
  g.getWorldQuaternion(_hq);
  _hf.set(0, 0, 1).applyQuaternion(_hq);
  _hPose.x = _hv.x; _hPose.y = _hv.y; _hPose.z = _hv.z;
  _hPose.fx = _hf.x; _hPose.fz = _hf.z;
  return _hPose;
}
/* 马身边的世界点：fwd 沿马头方向（+ = 鼻端更远），lat 沿马身**右手侧**
   （yaw=0 朝 +z 时右手是 −x ⇒ 要让开 +z 那一侧就传负值）。 */
function horseOffset(h, fwd, lat, out){
  const P = horsePose(h);
  const rx = P.fz, rz = -P.fx;
  out.x = P.x + P.fx * fwd + rx * lat;
  out.z = P.z + P.fz * fwd + rz * lat;
  return out;
}
const _gA = { x: 0, z: 0 }, _gB = { x: 0, z: 0 };
/* 点到线段最近距离（2D），最近点写进 out */
function segClosest(px, pz, ax, az, bx, bz, out){
  const dx = bx - ax, dz = bz - az;
  const l2 = dx * dx + dz * dz || 1;
  let t = ((px - ax) * dx + (pz - az) * dz) / l2;
  t = Math.max(0, Math.min(1, t));
  out.x = ax + dx * t; out.z = az + dz * t;
  return Math.hypot(px - out.x, pz - out.z);
}
/* 线段（a→b）到"马体轴线"的最近距离；返回 {d, cx, cz}（cx/cz = 马体上的最近点）
   ⚠️ 2026-10-29：原来只对**目标马**做这件事，实测人从草料堆走回马身边时，
      那条直线正好横穿停在院里的两匹辕马 —— 人-马最近顶点 0~2mm（真的穿进去了，
      见 outputs/_diag/groom-clip-track-2026-10-29.log）。现在改成通用胶囊判据，
      对**场上所有马**都用它。 */
const HORSE_AVOID = 0.30;                 // 走线时与马体胶囊的额外净空（m）
/* 厩舍实体在世界 x≈35.3~44.7、z≈−6.4~−2.6（对应 15e 的 BX/BZ 与马厩朝向）。
   z>−2.6 是厩前院场，不能误当成整片墙，否则马夫会绕到房子背后。 */
const STABLE_BLOCK = [{ x0: 35.3, x1: 44.7, z0: -6.4, z1: -2.6 }];
function inStableBlock(x, z, pad){
  const p = pad || 0;
  for (const b of STABLE_BLOCK){
    if (x > b.x0 - p && x < b.x1 + p && z > b.z0 - p && z < b.z1 + p) return true;
  }
  return false;
}
/* 场上所有马的胶囊（skip = 要排掉的那一匹，通常传目标马） */
/* 2026-11-24 · 第 5 批：马夫每帧都要（tickRoute 逐步验占用 + groomGoals 三个站位各推一次），
   原来每次新建数组 + 每匹马一个对象。改为**复用池**：返回的数组与记录只在下一次调用前有效 ——
   全部调用方（tickRoute / pushOutOfHorses / groomPath）都是"取来即用、用完即弃"，其间不会再调本函数。 */
const _capsOut = [], _capsPool = [];
export function allHorseCapsules(skip){
  const out = _capsOut;
  out.length = 0;
  try {
    for (const h of (horseLifeDebug() || [])){
      if (!h || !h.group || h === skip || !h.group.visible) continue;
      const P = horsePose(h);
      const c = _capsPool[out.length] || (_capsPool[out.length] = { x: 0, z: 0, fx: 0, fz: 1, role: null });
      c.x = P.x; c.z = P.z; c.fx = P.fx; c.fz = P.fz; c.role = h.role;
      out.push(c);
    }
  } catch (e){ /* 马还没装好：空表 = 不避让（退回原来的直走） */ }
  return out;
}
/* 站位若落在"别的马"身上，就沿马身法线推到净空之外（最多四轮，两匹马并排也够） */
/* out：写回的 [x, z]（2026-11-24 起由调用方给，原来每次 return 新数组） */
function pushOutOfHorses(x, z, skip, clear, out){
  const caps = allHorseCapsules(skip);
  let px = x, pz = z;
  for (let pass = 0; pass < 4; pass++){
    let moved = false;
    for (const C of caps){
      const d = segClosest(px, pz, C.x - C.fx * HORSE_CAP.half, C.z - C.fz * HORSE_CAP.half,
                           C.x + C.fx * HORSE_CAP.half, C.z + C.fz * HORSE_CAP.half, _gB);
      const need = HORSE_CAP.rad + clear;
      if (d >= need) continue;
      let nx = px - _gB.x, nz = pz - _gB.z;
      let nl = Math.hypot(nx, nz);
      if (nl < 1e-3){ nx = C.fz; nz = -C.fx; nl = 1; }   // 正落在轴线上：取马身法线
      nx /= nl; nz /= nl;
      px = _gB.x + nx * need;
      pz = _gB.z + nz * need;
      moved = true;
    }
    if (!moved) break;
  }
  out[0] = px; out[1] = pz;
  return out;
}
/* 活动马车与卸马车都进入障碍表；车体范围与 15d 的厢体一致（前沿不变、尾部向后延长）。 */
/* 2026-11-24 · 第 5 批：马夫走路时每帧调（tickRoute），原来每次 new Vector3 + Matrix4 + 数组。
   改为复用池（同 allHorseCapsules：结果只在下一次调用前有效，调用方都是即取即用）。 */
const _carsOut = [], _carsPool = [], _carsCenter = new THREE.Vector3();
function pushCarRec(car){
  if (!(car && car.visible && car.parent)) return;
  car.updateWorldMatrix(true, false);
  car.getWorldPosition(_carsCenter);
  const r = _carsPool[_carsOut.length] || (_carsPool[_carsOut.length] = { inverse: new THREE.Matrix4(), y: 0 });
  r.inverse.copy(car.matrixWorld).invert(); r.y = _carsCenter.y;
  _carsOut.push(r);
}
export function groomCars(){
  _carsOut.length = 0;
  const V = stableTravel();
  if (!V || !V.ready) return _carsOut;
  pushCarRec(V.car);
  const parked = V.parkedCars;
  if (parked) for (let i = 0; i < parked.length; i++) pushCarRec(parked[i]);
  return _carsOut;
}
const _gocV = new THREE.Vector3();       // groomOccupied 专用（一次寻路要调上千次，原每次 new）
export function groomOccupied(x, z, caps, cars, target){
  if (inStableBlock(x, z, 0.06)) return true;
  /* 不从围栏两端或厩舍背后绕出园外；允许在院门外沿围栏移动到门洞。 */
  if (x < 34.55 || x > 45.45 || z < -6.55) return true;
  /* 院墙外可从车门绕行，但不能穿过两侧围栏。坐标来自 makeStable 的围栏与门洞。 */
  if (z > -6.7 && z < 2.7 && (Math.abs(x - 34.4) < 0.20 || Math.abs(x - 45.6) < 0.20)) return true;
  if (Math.abs(z - 2.7) < 0.20 && x > 34.4 && x < 45.6 && (x < 38.4 || x > 41.6)) return true;
  for (const c of cars){
    const p = _gocV.set(x, c.y, z).applyMatrix4(c.inverse);
    if (Math.abs(p.x) < 1.02 && p.z > -2.01 && p.z < 1.08) return true;
  }
  for (const c of caps){
    const d = segClosest(x, z, c.x - c.fx * HORSE_CAP.half, c.z - c.fz * HORSE_CAP.half,
      c.x + c.fx * HORSE_CAP.half, c.z + c.fz * HORSE_CAP.half, _gB);
    /* 马体胶囊本身已比实测半宽 0.295m 大；另加 0.15m 给人物留空间。 */
    if (d < HORSE_CAP.rad + ((target && c.role === target.role) ? 0.04 : 0.15)) return true;
  }
  return false;
}
/* 小范围网格寻路：既检查马，也检查车厢、厩舍和围栏；无安全路径就等待重试。 */
export function groomPath(from, goal, target){
  const caps = allHorseCapsules(null), cars = groomCars(), step = 0.30;
  const x0 = 33.8, z0 = -7.2, nx = 44, nz = 43;
  const point = (ix, iz) => [x0 + ix * step, z0 + iz * step];
  const cell = p => [Math.max(0, Math.min(nx - 1, Math.round((p[0] - x0) / step))),
                     Math.max(0, Math.min(nz - 1, Math.round((p[1] - z0) / step)))];
  const total = nx * nz;
  const index = (x, z) => z * nx + x;
  const blocked = new Uint8Array(total), cost = new Float64Array(total), parent = new Int32Array(total);
  cost.fill(Infinity); parent.fill(-1);
  for (let z = 0; z < nz; z++) for (let x = 0; x < nx; x++){
    const p = point(x, z); blocked[index(x, z)] = groomOccupied(p[0], p[1], caps, cars, target) ? 1 : 0;
  }
  if (groomOccupied(goal[0], goal[1], caps, cars, target) || groomOccupied(from[0], from[1], caps, cars, target)) return null;
  const clearSegment = (a, b) => {
    const d = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const n = Math.max(1, Math.ceil(d / 0.06));
    for (let j = 1; j <= n; j++){
      const t = j / n;
      if (groomOccupied(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, caps, cars, target)) return false;
    }
    return true;
  };
  /* 四舍五入的格点可能落进马身：在附近找能直达的最近安全格，不强行清空障碍。 */
  const safeCell = (p, isStart) => {
    const [bx, bz] = cell(p); let best = null, bestD = Infinity;
    for (let dz = -2; dz <= 2; dz++) for (let dx = -2; dx <= 2; dx++){
      const x = bx + dx, z = bz + dz;
      if (x < 0 || x >= nx || z < 0 || z >= nz || blocked[index(x, z)]) continue;
      const q = point(x, z), d = Math.hypot(q[0] - p[0], q[1] - p[1]);
      if (d < bestD && (isStart ? clearSegment(p, q) : clearSegment(q, p))){ best = [x, z]; bestD = d; }
    }
    return best;
  };
  const a = safeCell(from, true), b = safeCell(goal, false);
  if (!a || !b) return null;
  const [sx, sz] = a, [gx, gz] = b, start = index(sx, sz), end = index(gx, gz);
  const open = [{ i: start, f: 0 }]; cost[start] = 0;
  while (open.length){
    let best = 0;
    for (let k = 1; k < open.length; k++) if (open[k].f < open[best].f) best = k;
    const cur = open.splice(best, 1)[0].i;
    if (cur === end) break;
    const cx = cur % nx, cz = Math.floor(cur / nx);
    for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++){
      if (!dx && !dz) continue;
      const x = cx + dx, z = cz + dz;
      if (x < 0 || x >= nx || z < 0 || z >= nz) continue;
      const next = index(x, z);
      if (blocked[next] || (dx && dz && (blocked[index(cx + dx, cz)] || blocked[index(cx, cz + dz)]))) continue;
      if (!clearSegment(point(cx, cz), point(x, z))) continue;
      const c = cost[cur] + Math.hypot(dx, dz);
      if (c >= cost[next]) continue;
      cost[next] = c; parent[next] = cur;
      open.push({ i: next, f: c + Math.hypot(gx - x, gz - z) });
    }
  }
  if (start !== end && parent[end] < 0){
    if (window.__groomRouteTrace) console.log('[groom-path] 网格不可达', from, goal);
    return null;
  }
  const rev = [];
  for (let i = end; i !== start && i >= 0; i = parent[i]) rev.push(point(i % nx, Math.floor(i / nx)));
  rev.reverse();
  const raw = [from, point(sx, sz), ...rev, goal];
  if (!raw.slice(1).every((p, i) => clearSegment(raw[i], p))){
    if (window.__groomRouteTrace) console.log('[groom-path] 网格边经过障碍', raw);
    return null;
  }
  /* 用视线检查压缩路线：每次取最远的安全节点，不能抄近路穿过障碍边角。 */
  const path = [from];
  let i = 0;
  while (i < raw.length - 1){
    let j = raw.length - 1;
    while (j > i + 1 && !clearSegment(raw[i], raw[j])) j--;
    path.push(raw[j]); i = j;
  }
  return path;
}
function routeToHorse(a, goal, h, speed){
  const from = [a.pos.x, a.pos.z];
  const pts = groomPath(from, goal, h || groomHorse());
  if (!pts){
    a.def.route = null; a.walkOff = true; a.arrived = false;
    if (window.__groomRouteTrace) console.warn('[groom-route] 无安全路径，等待重试', from, goal);
    return false;
  }
  giveRoute(a, pts, speed, 0);
  if (window.__groomRouteTrace) console.log('[groom-route] 安全路线 ' + JSON.stringify(pts));
  return true;
}
/* 四个"实时站位"（全部相对马此刻的位置）；没有马就是 null（退回原来站桩） */
const _gGoal = { feed: [0, 0], brush: [0, 0], idle: [0, 0], muzzle: [0, 0] };
function groomGoals(C){
  const H = groomHorse();
  if (!H) return null;
  const p = horseOffset(H, C.feedFwd, C.feedLat, _gA);
  _gGoal.feed[0] = p.x; _gGoal.feed[1] = p.z;
  const b = horseOffset(H, C.brushFwd, C.brushLat, _gA);
  _gGoal.brush[0] = b.x; _gGoal.brush[1] = b.z;
  const i = horseOffset(H, C.standFwd, C.standLat, _gA);
  _gGoal.idle[0] = i.x; _gGoal.idle[1] = i.z;
  const m = horseOffset(H, C.muzzleFwd, 0, _gA);
  _gGoal.muzzle[0] = m.x; _gGoal.muzzle[1] = m.z;
  /* 站位若压在别的马身上，先推出来。原为每帧一个 fix 闭包 + pushOutOfHorses 每次新数组；
     现在 pushOutOfHorses 直接写回 pt（先读完两个分量再写，与原"取回再赋值"等价）。 */
  const gf = _gGoal.feed, gb = _gGoal.brush, gi = _gGoal.idle;
  pushOutOfHorses(gf[0], gf[1], H, HORSE_AVOID, gf);
  pushOutOfHorses(gb[0], gb[1], H, HORSE_AVOID, gb);
  pushOutOfHorses(gi[0], gi[1], H, HORSE_AVOID, gi);
  _gGoal.H = H;
  return _gGoal;
}

/* 给访客路线（马车版）：
   下车点在东侧草地 → 绕过停在门口的马车 → 并回石板路 → 门内。
   ⚠️ 不能直接用 STABLE_ROAD_PTS[0]=(40,4.2)：那一点正好被停着的车占住。 */
/* 2026-10-29：终点改到**院门外**（石狮旁的平台）——主人到那里迎他。
   原来最后一截 [0,23.55]→[0,20.90] 是穿月洞门走到门内，现在不进门了。 */
const GUEST_ALIGHT = [[41.20, 4.20], [41.50, 5.40], [40.90, 6.60], [39.80, 8.60],
                      ...STABLE_ROAD_PTS.slice(1), MEET_GUEST];
/* 2026-10-29：GUEST_BACK_PTS 取代旧的 GUEST_HOME2（旧表从门内出发；见文件上方的路线常量）。 */

/* ── 马车/马夫的子状态机 ─────────────────────────────────────────────────────
   与 VISIT.phase 并行：主人回堂与客人上车是两件事，串成一条会互相等。
   states: parked → drivein → stop → tiewalk → tie → alight → wait
           → board → driveout → gone */
function tickCarriage(dt){
  const V = stableTravel();
  if (!V) return;
  /* 写意艺术处理：到访马车（= 马厩 TRAVEL.car）。到访导演层接手时落一次标（只写 userData，幂等） */
  if (V.car && V.car.userData && V.car.userData.artLicenseId !== 'carriage') markArtLicense(V.car, 'carriage');
  const guest = actorRef(VISIT.guestId), coach = actorRef(VISIT.coachId);
  if (!guest || !coach) return;
  const S = VISCAR;

  /* 到站后保持位置和里程不变，继续更新仍有步态的辕马，直到腿缓回站姿。 */
  if (S.last && S.state !== 'drivein' && S.state !== 'driveout' && S.state !== 'parked' && S.state !== 'gone'
      && V.slots.some(s => s.life && s.life.gaitW > 0.003)){
    travelCarriagePlace(S.last.x, S.last.z, S.last.yaw, S.s);
  }

  if (S.state === 'drivein'){
    /* 远端 ~75m：用 arriveSpeed 开进来，最后 12m 平滑收到 CARRY.speed（硬切换到 1.1 会"一顿"） */
    const remain = S.path.total - S.s;
    const v = CARRY.speed + (CARRY.arriveSpeed - CARRY.speed) * Math.min(1, remain / 12);
    S.s = Math.min(S.path.total, S.s + v * dt);
    const q = pathAt(S.path, S.s);
    const P = travelCarriagePlace(q.x, q.z, q.yaw, S.s);
    S.last = P;
    if (P){ setRide(guest, P, CARRY.seat, true); setRide(coach, P, CARRY.coach, true); }
    /* 礼仪·马夫接马：车进最后 15m（≈收速段）时常驻马夫就迎上去 —— 停车位是定的
       （arrive 终点 + 末段朝向），按它现算辕马头侧的站位；车停稳时他差不多也到了。 */
    if (VISIT.rite.groomTake && RITE.g === 'off' && remain < 15 && actorRef('groom')){
      const qe = pathAt(S.path, S.path.total);
      riteGroomStart({ x: qe.x, z: qe.z, yaw: qe.yaw });
    }
    if (S.s >= S.path.total - 1e-6){ S.state = 'stop'; S.t = 0; }
    return;
  }
  if (S.state === 'stop'){
    S.t += dt;
    if (S.last) setRide(guest, S.last, CARRY.seat, true);       // 客人仍坐着
    if (!S.coachOff) setRide(coach, S.last, CARRY.coach, true);
    /* 礼仪·马夫接马：车夫**留在车夫位握缰**，等常驻马夫走到辕马头侧接过缰绳再下车
       （见 'take' 与 tickRiteGroom）。全关时这一段整个跳过，走下面原来的"车夫自己系马"。 */
    if (VISIT.rite.groomTake && actorRef('groom')){
      if (RITE.g === 'off') riteGroomStart(S.last);
      if (S.t > 0.8){ S.state = 'take'; S.t = 0; }
      return;
    }
    if (S.t > 0.8 && !S.coachOff){
      S.coachOff = true;
      /* ⚠️ 2026-10-27 真 bug（老黄："马夫依旧是缩成一团，也没有任何动作"）：
         马夫从车夫位下来时 startTrip 只把 ride 清掉，**sitTarget 仍是 1** ⇒
         他下地后一路以坐姿（髋沉、两腿折叠）走到拴马桩、站在那儿，眼看着就是"缩成一团"。
         下车这一刻把 sitTarget 归零（sitW 在 1s 的 trip 里按 2.2/s 自然站直）。 */
      coach.sitTarget = 0;
      const g = carPoint(S.last, CARRY.coachGround.x, CARRY.coachGround.z);
      g.y = groundHeight(g.x, g.z);
      startTrip(coach, { x: g.x, y: g.y, z: g.z,
                         yaw: Math.atan2(g.x - S.last.x, g.z - S.last.z) }, 1.0,
        () => {
          S.state = 'tiewalk';
          const t = carPoint(S.last, CARRY.coachTie.x, CARRY.coachTie.z);
          t.y = groundHeight(t.x, t.z);
          giveRoute(coach, [[t.x, t.z]], 0.55, 0.15);
          coach.def.followFloor = true;
          coach.def.floorMax = 1.2;
        });
    }
    return;
  }
  if (S.state === 'tiewalk'){
    if (coach.arrived){ S.state = 'tie'; S.t = 0; }
    return;
  }
  /* 礼仪·马夫接马（2026-10-31）：常驻马夫牵缰（RITE.g 'rein'）之后车夫才跳下车
     （同 'stop' 里那一套下车：清坐姿、1.0s 插值落到车夫位旁），站在车侧看着他拴马；
     马拴好（tickRiteGroom 置 tieOn）且车夫已落地 ⇒ 客人下车（'alight'，与原链同一段）。 */
  if (S.state === 'take'){
    S.t += dt;
    if (S.last) setRide(guest, S.last, CARRY.seat, true);       // 客人仍坐着
    if (!S.coachOff){
      if (RITE.g === 'tie' || RITE.g === 'bucket' || RITE.g === 'back' || RITE.g === 'done'){
        S.coachOff = true;
        coach.sitTarget = 0;
        const g = carPoint(S.last, CARRY.coachGround.x, CARRY.coachGround.z);
        g.y = groundHeight(g.x, g.z);
        startTrip(coach, { x: g.x, y: g.y, z: g.z,
                           yaw: Math.atan2(g.x - S.last.x, g.z - S.last.z) }, 1.0,
          () => { coach.def.followFloor = true; coach.def.floorMax = 1.2; });
      } else if (S.last) setRide(coach, S.last, CARRY.coach, true);
    } else if (!coach.trip && S.last){
      const hd = carPoint(S.last, -0.40, 2.10);
      turnToward(coach, Math.atan2(hd.x - coach.pos.x, hd.z - coach.pos.z), dt);
    }
    if (S.tieOn && S.coachOff && !coach.trip){ S.state = 'alight'; S.t = 0; S.alighting = false; }
    return;
  }
  if (S.state === 'tie'){
    S.t += dt;
    /* 面对马头；抬手（tieTarget）—— 抬手权重在演员块里驱动肘/腕 */
    if (S.last){
      const hd = carPoint(S.last, -0.40, 2.10);
      turnToward(coach, Math.atan2(hd.x - coach.pos.x, hd.z - coach.pos.z), dt);
    }
    coach.tieTarget = true;
    if (S.t > 2.4){
      travelCarriageTied(true);                 // 引绳出现（"系好了"的可读证据）
      S.tieOn = true;
      S.state = 'alight'; S.t = 0; S.alighting = false;
    }
    return;
  }
  if (S.state === 'alight'){
    S.t += dt;
    if (!S.alighting && S.last) setRide(guest, S.last, CARRY.seat, true);
    if (S.t < 0.35){ guest.sitTarget = 0; return; }
    if (!S.alighting){
      S.alighting = true;
      guest.sitTarget = 0;
      const g = carPoint(S.last, CARRY.side.x, CARRY.side.z);
      g.y = groundHeight(g.x, g.z);
      startTrip(guest, { x: g.x, y: g.y, z: g.z,
                         yaw: Math.atan2(g.x - S.last.x, g.z - S.last.z) }, 1.15, null);
    }
    if (!guest.trip){ S.alighting = false; guest.ride = null; S.state = 'alighted'; }
    return;
  }
  /* 2026-11-02：客人进园后的等待段。车夫**不再被藏起来**（见下面 tickVisit 的显隐块），
     这里补上他在场的动作：车侧站一会儿 → 走到辕马头侧抬手查缰/马具 → 走回车侧，
     18s 一轮；面朝马头点与 'tie' 段同一处。只用已验过的两个落点（车夫位旁 / 系马位），
     走线贴着车右侧，不穿车厢与马体。 */
  if (S.state === 'wait'){
    if (S.last && !coach.trip){
      const restPt = carPoint(S.last, CARRY.coachGround.x, CARRY.coachGround.z);
      const tiePt = carPoint(S.last, CARRY.coachTie.x, CARRY.coachTie.z);
      const hd = carPoint(S.last, -0.40, 2.10);
      if (!S.coachRest){
        S.coachRest = true;
        S.coachWaitT = 0; S.coachWaitLeg = 'rest';
        coach.def.followFloor = true; coach.def.floorMax = 1.2;
        if (Math.hypot(restPt.x - coach.pos.x, restPt.z - coach.pos.z) > 0.35){
          giveRoute(coach, [[restPt.x, restPt.z]], 0.50, 0.10);
        } else {
          coach.def.route = null; coach.walkOff = true; coach.arrived = true;
        }
      }
      if (coach.arrived){
        S.coachWaitT = (S.coachWaitT || 0) + dt;
        const faceHorse = () => turnToward(coach, Math.atan2(hd.x - coach.pos.x, hd.z - coach.pos.z), dt);
        if (S.coachWaitLeg === 'rest'){
          faceHorse();
          if (S.coachWaitT > 18){
            S.coachWaitLeg = 'toHorse'; S.coachWaitT = 0;
            giveRoute(coach, [[tiePt.x, tiePt.z]], 0.50, 0.10);
          }
        } else if (S.coachWaitLeg === 'toHorse'){
          if (coach.arrived){ S.coachWaitLeg = 'check'; S.coachWaitT = 0; }
        } else if (S.coachWaitLeg === 'check'){
          faceHorse();
          coach.tieTarget = true;                 // 抬手查缰/摸马具（车身侧的可读动作）
          if (S.coachWaitT > 4){
            coach.tieTarget = false;
            S.coachWaitLeg = 'toRest'; S.coachWaitT = 0;
            giveRoute(coach, [[restPt.x, restPt.z]], 0.50, 0.10);
          }
        } else if (S.coachWaitLeg === 'toRest'){
          if (coach.arrived){ S.coachWaitLeg = 'rest'; S.coachWaitT = 0; }
        }
      }
    }
    return;
  }
  if (S.state === 'board'){
    S.t += dt;
    /* 解绳：先抬手放下（tieTarget=false），引绳收起 */
    if (coach.tieTarget || S.tieOn){ coach.tieTarget = false; travelCarriageTied(false); S.tieOn = false; }
    /* 客人从地面跨上车 */
    if (!S.boardStarted && !guest.trip){
      S.boardStarted = true;
      const seat = carSeat(S.last, CARRY.seat);
      /* ⚠️ sitTarget 要放在**回调**里：跨上去的 1.15s 里人还在抬腿，立刻切坐姿会读到"半蹲着飘"。
         ⚠️⚠️ 回调里**必须补 ride**（2026-10-24 修）：startTrip 一进来就把 ride 清空，
         而 trip 结束到 driveout 之间（等马夫走 1.41m + 跨上车，约 3.5s）没人再写它 ⇒
         下面"落地"分支看到 !ride && !trip 就把人按**地面高度**直接落下去：
         客人从座面（车基座 +0.615m）瞬沉到地面、还保持坐姿。 */
      startTrip(guest, { x: seat.x, y: seat.y, z: seat.z, yaw: seat.yaw }, 1.15,
        () => {
          S.guestOn = true;
          if (S.last) setRide(guest, S.last, CARRY.seat, true);
        });
    }
    /* 已上车的人每帧钉回座位（等价于 drivein 那几段的做法）：
       兜住"trip 刚结束、driveout 还没开始"的空窗，也让车若被挪动时人跟着走。 */
    if (S.guestOn && !guest.trip && S.last) setRide(guest, S.last, CARRY.seat, true);
    /* 马夫走到车夫位旁边再跨上去 */
    if (S.guestOn && !S.coachOn && !coach.trip && !S.coachWalk){
      S.coachWalk = true;
      const g = carPoint(S.last, CARRY.coachGround.x, CARRY.coachGround.z);
      g.y = groundHeight(g.x, g.z);
      giveRoute(coach, [[g.x, g.z]], 0.55, 0.1);
    }
    if (S.coachWalk && coach.arrived && !S.coachOn && !coach.trip){
      S.coachWalk = false;
      const box = carSeat(S.last, CARRY.coach);
      /* 马夫同理：没有这一句他跨上去了也会掉回地面（他同样开着 followFloor）。 */
      startTrip(coach, { x: box.x, y: box.y, z: box.z, yaw: box.yaw }, 0.9,
        () => {
          S.coachOn = true;
          if (S.last) setRide(coach, S.last, CARRY.coach, false);
        });
    }
    if (S.coachOn && !coach.trip && S.last) setRide(coach, S.last, CARRY.coach, false);
    if (S.guestOn && S.coachOn && !guest.trip && !coach.trip){
      S.odo = S.s;                          // 接续驶入终点的里程，车轮与马腿相位不跳
      S.state = 'driveout'; S.t = 0; S.leg = 'back'; S.legT = 0; S.s = 0;
    }
    return;
  }
  if (S.state === 'driveout'){
    S.t += dt;
    if (S.leg === 'back'){
      /* 倒车：车头仍朝院里（yaw π），位置向南退 3.4m。
         ⚠️ 里程走独立的 S.odo（**只增只减、绝不归零**）：旧写法把 S.s 直接当里程，
         而 S.s 是"本段走了多远"——调头结束时归零 ⇒ 车轮从 −6.2rad 一步跳到 0
         （约 2 圈），大辐条轮 15~25m 外也看得见；调头段又用它递增，同样在转折处跳。
         travelCarriagePlace 的 dist 同时驱动车轮转角与辕马四腿相位，必须连续。
         ⚠️⚠️ 2026-10-27 修（复核 A2）：进 back 段**不再硬设 yaw=π**。arrive 终点朝向是
         atan2(-0.9,-3.2) ≈ −2.868，硬切跳 15.7°。改为在倒车前 1m 内把车头从进站朝向
         平滑收到 π（0.27rad / 1.8s ≈ 0.15rad/s，远低于"转向"的读感阈值）。 */
      S.s = Math.min(3.4, S.s + CARRY.backSpeed * dt);
      S.odo -= CARRY.backSpeed * dt;          // 倒着走 ⇒ 里程递减（轮/腿反向）
      if (S.backYaw0 === null) S.backYaw0 = S.last ? S.last.yaw : Math.PI;
      const k = Math.min(1, S.s / 1.0);                    // 前 1m 倒车距离内完成收向
      const yaw = S.backYaw0 + angDiff(Math.PI, S.backYaw0) * k;
      const x = 40.0, z = 4.0 + S.s;
      const P = travelCarriagePlace(x, z, yaw, S.odo);
      S.last = P;
      setRide(guest, P, CARRY.seat, true); setRide(coach, P, CARRY.coach, true);
      if (S.s >= 3.4 - 1e-6){ S.leg = 'spin'; S.legT = 0; S.backYaw0 = null; }
      return;
    }
    if (S.leg === 'spin'){
      /* 原地调头（车马一起转，马跟着踏步）。
         ⚠️⚠️ 2026-10-27 修（复核 A2）：调头**不再收到 0**——离场首段朝向是
         atan2(1.3,1.2) ≈ 0.826，旧版收到 0 再切出去会一帧跳 47°。改为直接收到
         离场首段朝向（spin 开始时先建 outPath 取它的起点 yaw），
         1.15rad/s ⇒ 2.32rad 约 2.0s。 */
      S.legT += dt;
      if (!S.outPath) S.outPath = pathTable(CARRY.depart);
      const yawEnd = pathAt(S.outPath, 0).yaw;
      const yaw = Math.PI - Math.min(Math.PI - yawEnd, S.legT * CARRY.turnRate);
      S.odo += 0.55 * dt;                      // 原地踏步：让腿不是僵住的（里程接着累加）
      const P = travelCarriagePlace(40.0, 7.4, yaw, S.odo);
      S.last = P;
      setRide(guest, P, CARRY.seat, true); setRide(coach, P, CARRY.coach, true);
      if (S.legT * CARRY.turnRate >= Math.PI - yawEnd){
        S.leg = 'out'; S.legT = 0; S.s = 0;
      }
      return;
    }
    /* out：沿石板路向南走远，到终点连人带车隐去 */
    S.legT += dt;
    S.s = Math.min(S.outPath.total, S.s + CARRY.speed * dt);
    S.odo += CARRY.speed * dt;
    const q = pathAt(S.outPath, S.s);
    const P = travelCarriagePlace(q.x, q.z, q.yaw, S.odo);
    S.last = P;
    setRide(guest, P, CARRY.seat, true); setRide(coach, P, CARRY.coach, true);
    if (S.s >= S.outPath.total - 1e-6){
      S.state = 'gone';
      travelCarriageVisible(false);
      guest.holder.visible = false;
      coach.holder.visible = false;
      guest.ride = null; coach.ride = null;
      /* 车走了之后两人都进入隐藏态；清坐姿，避免 45s 后 resetVisit 把"坐着的人"
         直接放回马厩（resetVisit 里也有同样的清零，这里是双保险）。 */
      guest.sitTarget = 0; guest.sitW = 0;
      coach.sitTarget = 0; coach.sitW = 0; coach.offerW = 0;
    }
    return;
  }
}

/* ── 礼仪·马夫接马（2026-10-31）──────────────────────────────────────────────
   车进最后 15m 时由 'drivein' 叫起（'stop' 兜底）：常驻马夫放下手里的活（刷子按收工那 10% 收掉、草把放下），
   左手拎一只水桶，绕开院里的马（routeToHorse，同杂役的走线）走到右辕马肩外侧
   （车局部 0.95,1.95 —— 原来车夫系马站的那个已验过的位子）→
     rein 面向马头、右手抬起牵缰（复用握缰手位 tieW，左手仍拎桶）1.4s →
     tie  拴马 2.4s（与车夫系马同时长），到点引绳出现、VISCAR.tieOn ⇒ 客人可以下车 →
     bucket 转向放桶点、俯身（riteStoopW，同抓草的前俯 0.42）把桶放到右辕马口鼻外侧 2.2s →
     back 走回接马前的站位（白马旁的 idle 位；无马时回 def.spot）→ done，杂役接着跑。
   场上"只留一个马夫"的约定在这一段**有意放宽**：车夫坐在车上、常驻马夫在马头，
   两人同框只有约 10s（见 docs「礼仪三段」）。水桶留在原地，复位时收起。 */
const RITE_BOW_T = BOW.in + BOW.hold + BOW.out;
function riteBowCurve(t){
  const t1 = BOW.in, t2 = BOW.in + BOW.hold;
  if (t < t1) return ease01(t / BOW.in);
  if (t < t2) return 1;
  if (t < RITE_BOW_T) return 1 - ease01((t - t2) / BOW.out);
  return 0;
}
function riteGroomStart(P){
  const gm = actorRef('groom');
  if (!gm || !P){ RITE.g = 'done'; return; }
  RITE.g = 'go'; RITE.gt = 0; RITE.replanAt = 0;
  gm.riteBusy = true;
  if (GROOM_H.held && GROOM_H.horse){ holdHorse(GROOM_H.horse, false); GROOM_H.held = false; }
  if (gm.brushT > 0) gm.brushT = Math.max(gm.brushT, BRUSH.dur * 0.9);   // 刷子按收工那一段收掉
  gm.hayHeld = false; gm.chore = 'idle'; gm._goalKey = null;
  const G = gm.def.chores ? groomGoals(gm.def.chores) : null;
  RITE.home = G ? [G.idle[0], G.idle[1]] : [gm.def.spot.x, gm.def.spot.z];
  if (!RITE.bucket) RITE.bucket = makeWaterBucket(scene);
  RITE.bucket.visible = true;
  RITE.bucketPt = null;
  gm.riteBucket = RITE.bucket; gm.riteBucketU = 0; gm.riteStoopW = 0;
  const t = carPoint(P, RITE_PTS.groomTie.x, RITE_PTS.groomTie.z);
  RITE.tiePt = [t.x, t.z];
  routeToHorse(gm, RITE.tiePt, null, 0.62);
}
/* 礼仪·门房迎客（2026-11-04）：与主相位并行的状态机（RITE.b，见 riteSendBoys）。
   go   门房小跑在路上（riteSendBoys 已 giveRoute）；到岗后等客人站定（guest.arrived）
   bow  客人站定 ⇒ 趋前到客人面前 1.1m，转正作揖（tieTarget 并手 + riteBowW 前俯，
        与 announce 同一套时序）——礼毕退回迎客位侧，面朝客人（恭送姿态）
   back 走回 greetBoy ⇒ done（守在门口侧位；riteBusy 解除）
   ⚠️ 迎客位在客人右前方（东侧），主人的出迎位在门内西侧（MEET_HOST）——门房不占
      主客相见的视线；趋前 1.1m 在 bowDist（1.2–1.5）下限之下，孩童揖短一点合礼。 */
function tickRiteBoy(dt){
  const p = actorRef('child1'), guest = actorRef(VISIT.guestId);
  if (!p || !guest){ RITE.b = 'done'; return; }
  if (RITE.b === 'go'){
    if (p.arrived && guest.arrived){
      const dx = RITE_PTS.greetBoy[0] - guest.pos.x, dz = RITE_PTS.greetBoy[1] - guest.pos.z;
      const L = Math.hypot(dx, dz) || 1;
      giveRoute(p, [[guest.pos.x + dx / L * 1.1, guest.pos.z + dz / L * 1.1]], 0.9, 0, 1.2);
      RITE.b = 'bow'; RITE.bt = -1;          // −1 = 转正等待段（同 announce 的 v.rt 口径）
    }
    return;
  }
  if (RITE.b === 'bow'){
    const dp = turnToward(p, yawToOther(p, guest), dt);
    if (RITE.bt < 0){
      if (p.arrived && dp < 0.10) RITE.bt = 0;   // 转正后才开始拜
    } else {
      RITE.bt += dt;
      p.tieTarget = true;
      p.riteBowW = riteBowCurve(RITE.bt);
      if (RITE.bt > RITE_BOW_T){
        p.riteBowW = 0; p.tieTarget = false;
        /* 礼毕沿来路小跑回家（差事办完回主子身边侍立）。⚠️ 必须是**多点**路线：
           单点退场会把 def.route 覆盖成 [gb]，walkback 的"原路倒走"候选要求
           pts.length > 1 ⇒ 无路可倒 ⇒ 每场结束兜底瞬移 29m（2026-11-04 首跑实测）。
           沿 porterGreet 倒序走回 = 家正好是路线末点，到家后 walkback 自动跳过他。 */
        giveRoute(p, [[p.pos.x, p.pos.z], ...[...RITE_PTS.porterGreet].reverse()],
                  1.1 * WALK_K, 0, 2.45, p.def.spot.yaw);
        RITE.b = 'back';
      }
    }
    return;
  }
  if (RITE.b === 'back'){
    if (p.arrived){ RITE.b = 'done'; p.riteBusy = false; }
  }
}
function tickRiteGroom(dt){
  const gm = actorRef('groom'), P = VISCAR.last;
  if (!gm || !P){ RITE.g = 'done'; return; }
  RITE.gt += dt;
  const faceTo = (x, z) => turnToward(gm, Math.atan2(x - gm.pos.x, z - gm.pos.z), dt);
  if (RITE.g === 'go'){
    /* 辕马还在往里开 ⇒ 每 1.5s 按马的当前位置重算一次绕行（同杂役 goTo 的道理） */
    if (!gm.arrived && RITE.gt - (RITE.replanAt || 0) > 1.5 &&
        Math.hypot(RITE.tiePt[0] - gm.pos.x, RITE.tiePt[1] - gm.pos.z) > 0.6){
      RITE.replanAt = RITE.gt;
      routeToHorse(gm, RITE.tiePt, null, 0.62);
    }
    /* 兜底 40s：路线被挡也不能让接马卡住整场（客人下车要等 tieOn） */
    if (gm.arrived && VISCAR.state !== 'take' && VISCAR.state !== 'stop'){
      /* 先到了：站在辕马头侧等车停稳（面朝车来的方向），停稳前不伸手 */
      faceTo(P.x, P.z);
      return;
    }
    if (gm.arrived || RITE.gt > 40){ RITE.g = 'rein'; RITE.gt = 0; gm.walkOff = true; gm.tieTarget = true; }
    return;
  }
  if (RITE.g === 'rein' || RITE.g === 'tie'){
    const hd = carPoint(P, -0.40, 2.10);
    faceTo(hd.x, hd.z);
    gm.tieTarget = true;
    if (RITE.g === 'rein' && RITE.gt > 1.4){ RITE.g = 'tie'; RITE.gt = 0; }
    else if (RITE.g === 'tie' && RITE.gt > 2.4){
      travelCarriageTied(true);                 // 引绳出现（"拴好了"的可读证据，同车夫系马）
      VISCAR.tieOn = true;
      gm.tieTarget = false;
      const b = carPoint(P, RITE_PTS.bucket.x, RITE_PTS.bucket.z);
      RITE.bucketPt = [b.x, b.z];
      RITE.bucketY = groundHeight(b.x, b.z);
      RITE.g = 'bucket'; RITE.gt = 0;
    }
    return;
  }
  if (RITE.g === 'bucket'){
    faceTo(RITE.bucketPt[0], RITE.bucketPt[1]);
    const t = RITE.gt;
    gm.riteStoopW = t < 0.6 ? ease01(t / 0.6) : (t < 1.6 ? 1 : Math.max(0, 1 - ease01((t - 1.6) / 0.6)));
    gm.riteBucketU = Math.max(0, Math.min(1, (t - 0.3) / 0.9));
    if (t > 2.2){
      gm.riteStoopW = 0;
      gm.riteBucket = null;                     // 桶留在地上（位置停在上一帧的落点）
      routeToHorse(gm, RITE.home, null, 0.55);
      RITE.g = 'back'; RITE.gt = 0;
    }
    return;
  }
  if (RITE.g === 'back'){
    if (gm.arrived || RITE.gt > 40){
      RITE.g = 'done';
      gm.riteBusy = false;
      gm.walkOff = true;
      gm.chore = 'idle'; gm.choreT = 2; gm._goalKey = null;
    }
  }
}

/* 游园：单列（主人领路、客人跟 0.95m），同一条弧长驱动，拐弯不会拉成一前一后 */
function driveTour(dt){
  const v = VISIT;
  const host = actorRef(v.hostId), guest = actorRef(v.guestId);
  if (!host || !guest) return;
  const P = v.tourPath;
  /* 让行（见 YIELD）：主人或随行的客人下一步撞进玩家 ⇒ 整列停（单列间距 TOUR.gap 不变） */
  const WP = walkerPos();
  if (WP){
    const s1 = Math.min(P.total, v.tourS + TOUR.speed * dt);
    const h1 = pathAt(P, s1), g1 = pathAt(P, Math.max(0, s1 - TOUR.gap));
    const hit = stepBlocked(WP, host.y, host.pos.x, host.pos.z, h1.x, h1.z)
             || stepBlocked(WP, guest.y, guest.pos.x, guest.pos.z, g1.x, g1.z);
    if (yieldNow(v, hit, dt)){
      for (const a of [host, guest]){ a.moved = 0; a.moveW = approach(a.moveW, 0, dt / 0.45); }
      return;
    }
  }
  v.tourS = Math.min(P.total, v.tourS + TOUR.speed * dt);
  const qh = pathAt(P, v.tourS);
  const qg = pathAt(P, Math.max(0, v.tourS - TOUR.gap));
  for (const [a, q] of [[host, qh], [guest, qg]]){
    a.pos.x = q.x; a.pos.z = q.z;
    const e = angDiff(q.yaw, a.yaw);
    const d = GAIT.turn * dt;
    a.yaw += Math.abs(e) <= d ? e : (e > 0 ? d : -d);
    a.moved = TOUR.speed * dt;
    a.step += a.moved;
    a.moveW = approach(a.moveW, 1, dt / 0.40);
  }
  if (v.tourS >= P.total - 1e-6){
    host.arrived = guest.arrived = true;
    host.moveW = guest.moveW = 0;
    host.def.stepUp = guest.def.stepUp = 0.42;   // 游园结束，收回上桥的宽窗口
    /* 位置交回 tickRoute（见 tourgo 的注释：不回 false 的话 hostback 给路线也走不动） */
    host.pairDrive = guest.pairDrive = false;
    v.phase = 'eface'; v.t = 0;
  }
}

/* 开演（条件满足时）：马车已在路上，客人在车里，马夫在车夫位。 */
/* ── 常驻男仆的显隐 ────────────────────────────────────────────────────────
   ⚠️ 2026-10-27 曾经"车夫上场就把常驻马夫收起来"，理由是两人共用同一件 GLB、
   穿着/头巾/身材一样，同框读作"两个马夫"。2026-11-02 老黄改定了人设：
   **常驻马厩的男仆 + 只赶车的车夫**，两人本来就该同时在场，靠号衣颜色/身高区分
   （见 DEFS 的 livery / height）。所以到访期间不再收起男仆，这个函数只留给复位用。 */
function setGroomVisible(v){
  const gm = actorRef('groom');
  if (gm) gm.holder.visible = !!v;
}

function startVisit(){
  const V = stableTravel();
  const guest = actorRef(VISIT.guestId), coach = actorRef(VISIT.coachId), host = actorRef(VISIT.hostId);
  if (!V || !guest || !coach || !host) return false;
  const a0 = CARRY.arrive[0], a1 = CARRY.arrive[1];
  const yaw0 = Math.atan2(a1[0] - a0[0], a1[1] - a0[1]);
  const P = travelCarriagePlace(a0[0], a0[1], yaw0, 0);
  if (!P) return false;
  VISCAR.state = 'drivein'; VISCAR.s = 0; VISCAR.t = 0;
  VISCAR.path = pathTable(CARRY.arrive); VISCAR.last = P;
  VISCAR.alighting = false; VISCAR.coachOff = false; VISCAR.tieOn = false;
  VISCAR.boardStarted = false; VISCAR.guestOn = false; VISCAR.coachOn = false; VISCAR.coachWalk = false; VISCAR.coachRest = false;
  VISCAR.coachWaitT = 0; VISCAR.coachWaitLeg = '';
  VISCAR.leg = ''; VISCAR.outPath = null; VISCAR.odo = 0; VISCAR.backYaw0 = null;
  travelCarriageVisible(true);
  travelCarriageTied(false);

  guest.holder.visible = true;
  guest.def.route = null;
  guest.def.floorRay = true; guest.def.followFloor = true; guest.def.floorMax = 1.20;
  guest.def.stepUp = 0.42;
  guest.walkOff = true; guest.arrived = false; guest.trip = null; guest.tieW = 0;
  setRide(guest, P, CARRY.seat, true);

  coach.def.route = null; coach.walkOff = true; coach.arrived = false;
  coach.trip = null; coach.tieTarget = false; coach.tieW = 0; coach.coachW = 0;
  coach.holder.visible = true;
  setRide(coach, P, CARRY.coach, true);
  /* 2026-11-02：车夫与常驻男仆是两个不同的人设，常驻男仆不该在到访期间消失
     （他要继续喂马/刷马，接马礼仪也用他）。 */
  setGroomVisible(true);

  host.walkOff = true; host.arrived = false; host.trip = null;
  return true;
}

/* 复位（重播前）：把人、车、马夫都放回原位，客人重新藏起来等下一场。 */
/* 重播复位的"避镜头"名单（2026-10-30 第 0 周热修）：done 冷却 45s 后 resetVisit 把
   主人从水榭、马车从路上**瞬移**回起点 —— 镜头恰在近处时用户看到的就是"人/车闪现"。
   复位前量相机距离，近于 24m（约等于默认俯视全景的读屏下限，再远闪现缩成几个像素）
   的先藏起来，0.9s 后在起点"走开场"式地亮回来。探针快进走的是同一条 tickVisit 路径。 */
const _avoidReveal = [];                       // { o, t }：藏起来等复亮的对象
const _AVOID_DIST = 24, _AVOID_WAIT = 0.9;
const _avV = new THREE.Vector3();
function avoidCameraReveal(o){
  /* 复位前调用：此刻对象还在"终态位置"，量它到相机的距离即可 */
  if (o.visible && camera.position.distanceTo(o.getWorldPosition(_avV)) < _AVOID_DIST){
    o.visible = false;
    _avoidReveal.push({ o, t: _AVOID_WAIT });
  }
}

/* ── 到访导演层的相位名（2026-10-30 · 架构收口）──────────────────────────────
   ⚠️ 这是一张**纯声明表**，不是重构：分派逻辑仍然是一串 `if (v.phase === 'x')`。
   收进来的唯一目的，是让"相位名"从散落各处的字符串字面量变成**可被检查的东西**：
     · 26 个分支 × 28 处赋值，此前全靠人工对齐 —— 拼错一个字母（`'wrap'` 写成
       `'warpp'`）= 那一相位**永不执行**，整场戏静默停在那里，无报错、无告警，
       只有盯 13 分钟的画面才看得见（正是本项目反复踩的"状态全对、门禁全绿"形状）。
     · 现在 `visit-carriage-guard` 有一条断言：所有出现在赋值右侧的相位名都必须
       在这张表里（见 probe/visit-carriage-guard.mjs 的 ①f）。
   表里顺序 = 正常主线的先后（不是强制的状态图，有几个相位可跳过/可重入：
   例如 `tour` 在 wrap 前可反复回到 eface，`done` 之后等 resetVisit 回 idle）。
   改相位机时：**先加名字进这张表，再写分支**。 */
export const VISIT_PHASES = Object.freeze([
  'idle',                                  // 等条件（白昼、无雨雪、车马就位）
  'carIn',                                 // 马车进场 → 停稳 → 系马 → 客人下车
  'stow',                                  // 主人放下卷轴即出迎（2026-11-04 迎客版：不等门房通报；
                                           //   门房的迎客揖在并行状态机 RITE.b / tickRiteBoy 里演）
  'gwalk', 'face', 'bow', 'line', 'pair',  // 走到位上 → 对视 → 作揖 → 并肩 → 同行
  'hall',                                  // 进厅
  'enter', 'seat',                         // 进堂 → 入座
  'serve', 'offer',                        // 礼仪·奉茶：书童端盏入堂 → 俯身奉茶（可关）
  'tea', 'sit',                            // 主人举盏 → 对坐
  'rise',                                  // 起身
  'exit', 'eline', 'epair',                // 出厅 → 排成一列 → 并肩
  'tourgo', 'tour',                        // 去巡游起点 → 巡游中（可重入）
  'eface', 'ebow', 'wave',                 // 院门外对视 → 作揖 → 挥手道别
  'topav',                                 // 走到马车旁
  'listen',                                // 回水榭听琴
  'wrap',                                  // 收尾（等客人上车驶离）
  'done',                                  // 收场，冷却 45s
  'homing',                                // 走回原位（VISIT_POLICY.walkback，可关）→ resetVisit → idle
]);

/* 礼仪三段的复位：两书童的身份/道具/权重、马夫接马的子状态与水桶。
   ⚠️ 全关的场次里这些字段从来没被写过 ⇒ 这里整段跳过（不碰任何进快照的字段）。 */
function riteReset(){
  const r = VISIT.rite;
  if (!r.porter && !r.tea && !r.groomTake && RITE.g === 'off') return;
  for (const id of ['child1', 'child2']){
    const c = actorRef(id);
    if (!c) continue;
    c.riteBusy = false; c.riteBowW = 0; c.tieTarget = false; c.tieW = 0;
    c.riteCupOn = false;
    if (c.riteCup) c.riteCup.visible = false;
  }
  const gm = actorRef('groom');
  if (gm && RITE.g !== 'off'){
    if (RITE.g !== 'done'){ gm.walkOff = true; gm.def.route = null; gm.arrived = false; }
    gm.riteBusy = false; gm.riteBucket = null; gm.riteBucketU = 0; gm.riteStoopW = 0;
    gm.tieTarget = false; gm.chore = 'idle'; gm._goalKey = null;
  }
  if (RITE.bucket) RITE.bucket.visible = false;
  RITE.g = 'off'; RITE.gt = 0; RITE.bucketPt = null;
  RITE.b = 'off'; RITE.bt = 0;
  /* 2026-11-07 主客进出堂鞠躬的两个"本趟已行过礼"标记，散场必须清，
     否则下一场戏里童子一次都不拜（标记还是 true）。 */
  VISIT.riteGreetIn = VISIT.riteGreetOut = false;
  VISIT.greetT = VISIT.greetOutT = undefined;
  VISIT.greetWho = VISIT.greetOutWho = null;
}

function resetVisit(hostHome){
  const guest = actorRef(VISIT.guestId), coach = actorRef(VISIT.coachId), host = actorRef(VISIT.hostId);
  /* 避镜头（见上）：主人与马车在**移动前**先量、先藏。
     hostHome = 走回去已经到位（homingFinish 传入）⇒ 不藏，否则近景里会白闪 0.9s。 */
  if (host && !hostHome) avoidCameraReveal(host.holder);
  const V = stableTravel();
  const hideTravel = !!(V && V.ready && V.group && V.group.visible
    && camera.position.distanceTo(V.group.getWorldPosition(_avV)) < _AVOID_DIST);
  VISIT.age = 0;
  travelCarriagePark();
  travelCarriageVisible(true);
  if (hideTravel){
    /* 只隐藏被挪回原位的车、辕马和软影；马厩与其他马匹不能跟着闪没。 */
    for (const o of [V.car, V.blob, ...V.slots.map(s => s.group)]){
      if (!o || !o.visible) continue;
      o.visible = false;
      _avoidReveal.push({ o, t: _AVOID_WAIT });
    }
  }
  travelCarriageTied(false);
  VISCAR.state = 'parked'; VISCAR.t = 0; VISCAR.s = 0; VISCAR.last = null;
  VISCAR.alighting = false; VISCAR.coachOff = false; VISCAR.tieOn = false;
  VISCAR.boardStarted = false; VISCAR.guestOn = false; VISCAR.coachOn = false; VISCAR.coachWalk = false; VISCAR.coachRest = false;
  VISCAR.coachWaitT = 0; VISCAR.coachWaitLeg = '';
  VISCAR.leg = ''; VISCAR.outPath = null; VISCAR.odo = 0; VISCAR.backYaw0 = null;
  if (guest){
    guest.ride = null; guest.trip = null;
    guest.sitTarget = 0; guest.sitW = 0; guest.offerW = 0; guest.seatY = undefined;
    guest.def.route = null; guest.walkOff = true; guest.arrived = false; guest.moveW = 0;
    guest.pos.x = guest.def.spot.x; guest.pos.z = guest.def.spot.z;
    guest.y = groundHeight(guest.pos.x, guest.pos.z);
    guest.yaw = guest.def.spot.yaw;
    guest.floorY = null; guest.floorDone = false; guest.floorTries = 0;
    guest.holder.visible = false;
  }
  if (coach){
    coach.ride = null; coach.trip = null; coach.tieTarget = false;
    coach.tieW = 0; coach.coachW = 0;
    /* ⚠️ 2026-10-27 真 bug（老黄："马夫依旧是缩成一团，也没有任何动作"）：
       setRide(..., true) 把 sitTarget 置 1，复位时只清了 ride/trip ⇒ 马夫回到马厩
       仍保持坐姿（髋沉、两腿折叠）站在原地，像一团缩着的人，且刷马动作被坐姿盖掉。
       guest 那一支一直有清零（见上），coach 漏了同一行。 */
    coach.sitTarget = 0; coach.sitW = 0; coach.offerW = 0;
    coach.moveW = 0; coach.brushT = 0; coach.brushW = 0;
    coach.pos.x = coach.def.spot.x; coach.pos.z = coach.def.spot.z;
    coach.y = coach.def.spot.y !== undefined ? coach.def.spot.y : groundHeight(coach.pos.x, coach.pos.z);
    coach.yaw = coach.def.spot.yaw;
    coach.floorY = null; coach.floorDone = false; coach.floorTries = 0;
    coach.walkOff = true; coach.arrived = false; coach.def.route = null;
    /* 车夫只属于到访：复位后藏起来，马厩交给常驻 groom（否则同一件 GLB 的两个人
       会在 38,1.3 重叠，用户又看到"两个马夫"）。下一次 startCarVisit 会重新显示。 */
    coach.holder.visible = false;
    /* 车夫退场 ⇒ 常驻马夫回到马厩（场上始终只有一个马夫） */
    setGroomVisible(true);
  }
  /* 两书童：复位时回堂前各自的位子。
     ⚠️ 2026-10-27 必须加这一段：他们跑到井边后会**留在井边**，而下一场到访的
        路线仍从堂前开始 ⇒ 起手第一步就是从井边直线穿回堂前（横穿池塘）。
        用户看到的"两个小孩子趟着池子边缘过去"有很大概率就是第二场以后的重播。
        复位时把人放回原位、清掉旧路线与 stepUp，下一场由 stow 相位重新给路线。 */
  for (const id of ['child1', 'child2']){
    const c = actorRef(id);
    if (!c) continue;
    c.ride = null; c.trip = null;
    c.def.route = null; c.walkOff = true; c.arrived = false;
    c.target = 0; c.moveW = 0; c.moved = 0; c.step = 0;
    c.pos.x = c.def.spot.x; c.pos.z = c.def.spot.z;
    c.y = groundHeight(c.pos.x, c.pos.z);
    c.yaw = c.def.spot.yaw;
    c.floorY = null; c.floorDone = false; c.floorTries = 0; c.sampleT = 0;
    c.def.stepUp = 0.42; c.def.floorMax = 1.20;
  }
  if (host){
    host.ride = null; host.trip = null;
    /* 2026-11-04 与 scholar.spot 同值（台阶南扩后旧 −5.7 落在踏面/立面上，snap 0.65 的根） */
    host.pos.x = 1.2; host.pos.z = -5.05;
    host.y = groundHeight(host.pos.x, host.pos.z);
    host.yaw = 0.42;
    host.sitTarget = 0; host.sitW = 0; host.offerW = 0; host.moveW = 0; host.arrived = false;
    host.seatY = undefined;
    host.scrollW = 0; host.scrollPhase = 0; host.scrollT = 0; host.teaT = 0; host.sipW = 0;
    host.def.stepUp = 0.42; host.def.floorMax = 2.45;
    host.def.route = { pts: HOST_GREET_PTS, speed: 0.86 * WALK_K, pause: [0, 0], mode: 'once' };
    host.target = 1; host.walkOff = true; host.waitT = 0;
    host.floorY = null; host.floorDone = false; host.floorTries = 0;
    if (!_avoidReveal.some(r => r.o === host.holder)) host.holder.visible = true;
  }
  /* 并排 / 游园段的"位置归导演层"标记（2026-11-24 · 批次 3）：正常收尾时 drivePair / driveTour
     到终点自己清；但全场看门狗（1500s）在 pair / tour 中途 resetVisit 时它还是 true ⇒
     tickRoute 第一行就 return，下一场主人拿到出迎路线却**一步不动**，整场停在 gwalk，
     看门狗再复位也不清 ⇒ 永久卡死（仿真 outputs/_diag/visit-abort-20261124.mjs：
     pair / tour 中途复位后 2400s 内停在 gwalk、age 805；清掉后下一场 378s 到 done）。
     正常路径到这里时两者已是 false ⇒ 基线逐帧不变。 */
  if (host) host.pairDrive = false;
  if (guest) guest.pairDrive = false;
  riteReset();
  VISIT.phase = 'idle'; VISIT.t = 0; VISIT.bowW = 0;
  VISIT.tourS = 0; VISIT.guestSent = false; VISIT.hostAtQin = false; VISIT.waveW = 0;
}

/* ── 重播复位"走回去"（2026-10-31 · b4-walk）────────────────────────────────
   旧行为：done 冷却 45s 后 resetVisit 把主人（水榭抚琴人旁）、两书童（门内岗位 / 月台西侧 /
   井边）**瞬移**回堂前，只靠 avoidCameraReveal 挑"离镜头 ≥24m"来遮 —— 远景里仍看得见人闪回去。
   新行为（VISIT_POLICY.walkback，默认开）：
     · 冷却到点先给每位步行者找一条**已验过的原路**倒着走（WALKBACK.paths）：
         主人   水榭 → HOST_PAVILION_PTS 倒走到假山东侧 → HOST_GREET_PTS 倒走（廊道/拱桥/踏跺）→ 堂前；
         书童   本场最后那条路线倒走（门房岗位 / 井边），或奉茶候场路 RITE_PTS.teaSide 倒走 → 原位。
       起点离人 ≤ startTol、终点离原位 ≤ endTol 才算"找到"；
     · 走的条件：holder 可见 + 人在相机视锥里 + 离相机 ≤ seeMax + 路长 ≤ pathMax。
       走路复用 giveRoute/tickRoute（同一套步态、站住转身、followFloor 踏面射线），
       速度 ≤1.05m/s ⇒ 0.4s 一帧最多 0.42m（回归网断"单帧 ≤0.5m"）；到位后原地转回起始朝向；
     · 兜底瞬移：看不见 / 路太远 / 找不到路 / 超时（路长/速度 × slack + extra 秒）仍没到 ——
       这些人留在原地，等全员结束由 resetVisit 一次放回去（与旧行为同一处代码），
       近镜头的照旧走 avoidCameraReveal；每一次可见的瞬移都记进 VISIT.homeSnaps / homeLog。
     · 一个可走的人都没有 ⇒ 不进 homing，当帧 resetVisit（= 旧行为逐帧一致）。
   ⚠️ 全部新状态挂在 VISIT.home* 上，`?walkback=0` 时一个字段都不写 ⇒ 三份原基线逐帧不变。 */
const WALKBACK = {
  /* child1 1.3×WALK_K 小跑（2026-11-04）：迎客版他的"家"在先生身边、最后位置在园门口，
     回家要走 45m+ 的出迎线倒序——旧速 1.05 走完要 ~78s，超 45s 冷却 ⇒ 每场结束都兜底
     瞬移 29m（基线门禁"不该有兜底瞬移"红）。孩童小跑回家不怪；主人仍用游园步速。 */
  speed: { scholar: 0.62 * WALK_K, child1: 1.3 * WALK_K, child2: 1.05 },   // 主人用游园步速
  seeMax: 90, pathMax: 70,
  startTol: 1.2, endTol: 2.0,
  slack: 1.6, extra: 10,          // 超时 = 路长 / 速度 × slack + extra
  turnMax: 4,                     // 到位后转回朝向最多等 4s
  cap: 150,                       // homing 总时长硬上限（任何人卡住也不拖过这个数）
};
const _frus = new THREE.Frustum(), _frusM = new THREE.Matrix4(), _seeV = new THREE.Vector3();
function seenByCamera(a){
  if (!a.holder.visible) return false;
  camera.updateMatrixWorld();
  _frusM.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
  _frus.setFromProjectionMatrix(_frusM);
  _seeV.set(a.pos.x, a.y + a.def.height * 0.5, a.pos.z);
  return _frus.containsPoint(_seeV) && camera.position.distanceTo(_seeV) <= WALKBACK.seeMax;
}
const _d2 = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1]);
function homeOf(a){
  if (a.def.id === VISIT.hostId) return { pt: [1.2, -5.05], yaw: 0.42 };      // 与 scholar.spot 同值（2026-11-04 台阶南扩后从 −5.7 挪出）
  return { pt: [a.def.spot.x, a.def.spot.z], yaw: a.def.spot.yaw };
}
/* 候选原路（全部是本场里真走过、或礼仪段已验过的航点线），挑第一条首尾都对得上的 */
function homePath(a){
  const cur = [a.pos.x, a.pos.z], home = homeOf(a).pt;
  const cands = [];
  if (a.def.id === VISIT.hostId){
    cands.push([...HOST_PAVILION_PTS.slice(9)].reverse().concat([...HOST_GREET_PTS.slice(0, 18)].reverse()));
  } else {
    if (a.def.route && a.def.route.pts.length > 1) cands.push([...a.def.route.pts].reverse());
    if (a.def.id === 'child2') cands.push([...RITE_PTS.teaSide].reverse());
  }
  for (const c of cands){
    if (_d2(cur, c[0]) > WALKBACK.startTol || _d2(c[c.length - 1], home) > WALKBACK.endTol) continue;
    const pts = [cur, ...c];
    if (_d2(pts[pts.length - 1], home) > 0.05) pts.push(home);
    let len = 0;
    for (let i = 1; i < pts.length; i++) len += _d2(pts[i], pts[i - 1]);
    return { pts, len };
  }
  return null;
}
function homingStart(){
  const v = VISIT;
  v.homeLog = v.homeLog || []; v.homeSnaps = v.homeSnaps || 0;
  const walkers = [];
  for (const id of [v.hostId, 'child1', 'child2']){
    const a = actorRef(id);
    if (!a || a.ride || a.trip) continue;
    const P = homePath(a);
    if (!P || P.len < 0.3) continue;                      // 已在原位 / 没路 ⇒ 交给 resetVisit
    if (!seenByCamera(a) || P.len > WALKBACK.pathMax) continue;
    const sp = WALKBACK.speed[id] || 1.0;
    a.def.stepUp = 1.35;                                  // 拱桥 / 踏跺 / 水榭台阶（同 topav / riteSendBoys）
    a.sitTarget = 0;
    giveRoute(a, P.pts, sp, 0.4, id === v.hostId || id === 'child1' ? 2.45 : 1.70);
    walkers.push({ a, id, len: P.len, t: 0, limit: P.len / sp * WALKBACK.slack + WALKBACK.extra,
                   yaw: homeOf(a).yaw, turnT: 0, done: false, ok: false });
  }
  v.homeWalk = walkers;
  return walkers.length > 0;
}
/* 推进步行者；全员 done 返回 true */
function homingTick(dt){
  const v = VISIT;
  let all = true;
  for (const w of v.homeWalk){
    if (w.done) continue;
    w.t += dt;
    if (w.a.arrived){
      w.turnT += dt;
      if (turnToward(w.a, w.yaw, dt) < 0.03 || w.turnT > WALKBACK.turnMax){ w.done = true; w.ok = true; continue; }
    } else if (w.t > w.limit || v.t > WALKBACK.cap){
      w.done = true;                                      // 卡住超时 ⇒ 留给 resetVisit 兜底
      w.a.def.route = null; w.a.walkOff = true;
      continue;
    }
    all = false;
  }
  return all;
}
const _homeSnap = [];
function homingFinish(){
  const v = VISIT, host = actorRef(v.hostId);
  for (const w of v.homeWalk)
    v.homeLog.push({ id: w.id, len: +w.len.toFixed(2), t: +w.t.toFixed(2), ok: w.ok });
  /* 兜底计数：resetVisit 前后对比，"前后都可见且挪了 >0.5m"的就是一次可见瞬移 */
  _homeSnap.length = 0;
  for (const a of ACTORS) if (a.holder.visible) _homeSnap.push([a, a.pos.x, a.pos.z]);
  const hostHome = host && _d2([host.pos.x, host.pos.z], homeOf(host).pt) < 0.5;
  for (const id of ['child1', 'child2']){
    const c = actorRef(id);
    if (c && _d2([c.pos.x, c.pos.z], homeOf(c).pt) > 0.5) avoidCameraReveal(c.holder);
  }
  const V = stableTravel(), car = V && V.ready && V.group && V.group.visible ? V.group : null;
  const cx = car ? car.position.x : 0, cz = car ? car.position.z : 0;
  resetVisit(hostHome);
  for (const [a, x, z] of _homeSnap){
    if (!a.holder.visible && !_avoidReveal.some(r => r.o === a.holder)) continue;
    const d = Math.hypot(a.pos.x - x, a.pos.z - z);
    if (d > 0.5){ v.homeSnaps++; v.homeLog.push({ id: a.def.id, snap: +d.toFixed(2) }); }
  }
  /* 车本该已驶离（隐藏）；wrap 超时强制收尾时车还在路上 ⇒ 也是一次可见瞬移 */
  if (car){
    const d = Math.hypot(car.position.x - cx, car.position.z - cz);
    if (d > 0.5){ v.homeSnaps++; v.homeLog.push({ id: 'carriage', snap: +d.toFixed(2) }); }
  }
  if (v.homeLog.length > 64) v.homeLog.splice(0, v.homeLog.length - 64);   // 产品里无限循环，只留最近的
  v.homeWalk = null;
}

/* 礼仪：客人下车那一刻把两位书童派出去（门房小跑去门口迎客、奉茶的去月台西侧候场） */
function riteSendBoys(v){
  const p = v.rite.porter ? actorRef('child1') : null;
  if (p){
    p.riteBusy = true; p.def.stepUp = 1.35;
    /* 迎客版（2026-11-04）：1.1×WALK_K 小跑 ≈2.2m/s，快过新提速后的主人（1.68m/s）——
       两人同走出迎线，门房恒在前且间距越拉越大，不会追尾穿人。到岗后 faceAfter
       面朝客人来向（东南石板路）。RITE.b='go'：等客人站定再趋前作揖（见 tickRiteBoy）。 */
    const side = RITE_PTS.greetBoy;
    /* ⚠️⚠️ 2026-11-07 实测（outputs/_diag/gwalk-clash-20261107）：门房的 porterGreet 首段
       就是 HOST_GREET_PTS[1..]，**和主人走的是同一条线**；孩子只快 28% ⇒ 起步后
       两人最近距 **0.01m**（child1 在前、主人在后叠着走）。单纯提速/延迟出发都不解决
       —— 因为两个人共享同一条几何线，只要速度差不够大就会在某一点重合。
       修法：**给孩子一条横向偏移 0.9m 的平行线**（与 S3/S5 并排段用 offsetPath 的同一个做法，
       偏移量 0.9 = 两人身体半径和 0.46 的两倍，留足余量）。offsetPath 的 lat>0 = 行进方向
       右手侧；孩子往**右**偏（东侧靠墙那边是院门内空地，够走）。
       ⚠️ 偏移后终点也要跟着偏 —— 迎客位 greetBoy 是验过的点，最后一段单独接回去。 */
    const grPts = offsetPath(RITE_PTS.porterGreet, -0.9);
    /* ⚠️ offsetPath 会把首点也一起偏 0.9m（首点原本是 def.spot）。walkback 的"原路倒走"
       校验（homePath）要求 `路线倒序的尾点 === homeOf(def).pt`（误差 endTol 内），
       首点偏了 ⇒ 校验挂 ⇒ 孩子每场结束被兜底瞬移 29m（2026-11-07 实测：
       actor-replay-unit 报"单帧可见位移 66m"）。
       ⇒ 首点强制拉回 spot，让倒序尾点精确命中"家"。 */
    grPts[0] = [p.def.spot.x, p.def.spot.z];
    grPts[grPts.length - 1] = RITE_PTS.greetBoy;       // 末点回到验过的迎客位
    giveRoute(p, grPts, 1.25 * WALK_K, 0.2, 2.45,
              Math.atan2(1.30 - side[0], 24.40 - side[1]));
    RITE.b = 'go'; RITE.bt = 0;
  }
  const b = v.rite.tea ? actorRef('child2') : null;
  if (b){
    b.riteBusy = true; b.def.stepUp = 1.35;
    /* 候场位面朝**东**（2026-11-07 老黄第三次提："奉茶童子在门口的站立朝向还是不对，
       应该是面朝东面"）。旧注释写"面朝堂门"，但那条 atan2(0−side.x, −8.8−side.z) 算出来的
       是朝**西北**（实测 yaw ≈ −170.5°，几乎正对着墙），既不是堂门也不朝东。
       方位约定：+x = 东 ⇒ 面朝东 = yaw +π/2。与 DEFS 里 child2 的 spot.yaw 用同一个值。 */
    giveRoute(b, RITE_PTS.teaSide, 1.05, 0.6, 1.70, Math.PI / 2);
  }
}

function tickVisit(dt){
  const v = VISIT;
  const host = actorRef(v.hostId), guest = actorRef(v.guestId);
  if (!host || !guest) return;
  /* 复位避镜头的复亮计时（resetVisit 藏掉的主人/马车到点亮回来） */
  for (let i = _avoidReveal.length - 1; i >= 0; i--){
    const r = _avoidReveal[i];
    r.t -= dt;
    if (r.t <= 0){ r.o.visible = true; _avoidReveal.splice(i, 1); }
  }
  /* 全场看门狗（2026-10-30 第 0 周热修"等待超时会自动收尾"）：wrap 的 180s 强制
     收尾要求 hostAtQin —— 若主人自己卡在路上（航点被挡、踏面采样抖动），那个条件
     永远不成立，180s 兜底形同虚设，整场戏停在半路再也不重播。这里补全场闸：
     开场累计 1500s（仿真首场：礼仪全关 436.8s / 礼仪全开 512.8s；guard 快进 1280s 内到 done）仍未 done ⇒
     强制复位重播。每 60s 报一条卡在哪，可诊断。 */
  if (v.phase !== 'idle' && v.phase !== 'done' && v.phase !== 'homing'){
    v.age = (v.age || 0) + dt;
    if (v.age > 1500){
      console.warn('[visit] 全场 ' + v.age.toFixed(0) + 's 未收尾 ⇒ 强制复位重播（phase=' +
                   v.phase + ' car=' + VISCAR.state + '/' + (VISCAR.leg || '-') + '）');
      v.age = 0;
      resetVisit();
      return;
    }
    /* 送客之后（主人回水榭听琴：topav/listen/wrap）客人已走，入夜由"听琴"那条规则接管（抚琴人随戏可见），不打断。 */
    const guestGone = v.phase === 'topav' || v.phase === 'listen' || v.phase === 'wrap' || v.hostAtQin;
    if (!guestGone && visitMustAbort()){
      v.abortT = (v.abortT || 0) + dt;
      if (v.abortT > VISIT_ABORT_HOLD){
        v.abortT = 0;
        resetVisit();
        return;
      }
    } else v.abortT = 0;
  }
  tickCarriage(dt);
  if (RITE.g !== 'off' && RITE.g !== 'done') tickRiteGroom(dt);     // 礼仪·马夫接马（全关时恒 off）
  if (RITE.b !== 'off' && RITE.b !== 'done') tickRiteBoy(dt);       // 礼仪·门房迎客（2026-11-04，并行）
  else {
    /* 门房回到堂前侍立位（或关闭礼仪驻守原地）时：主客在堂前经过（pair/enter/exit/epair）
       转面面向主客中点（距离 < 9m 时跟随致礼），其余时刻正对台阶/主人方位（def.spot.yaw = 2.37），
       绝不背对主客。 */
    const c1 = actorRef('child1');
    if (c1 && !c1.riteBusy && c1.arrived &&
        Math.hypot(c1.pos.x - c1.def.spot.x, c1.pos.z - c1.def.spot.z) < 0.35){
      const mx = (host.pos.x + guest.pos.x) * 0.5, mz = (host.pos.z + guest.pos.z) * 0.5;
      const dist = Math.hypot(mx - c1.pos.x, mz - c1.pos.z);
      const courtyard = v.phase === 'pair' || v.phase === 'enter' || v.phase === 'exit' || v.phase === 'tourgo' || v.phase === 'tour' || v.phase === 'epair';
      const wantYaw = (courtyard && dist < 9.0) ? Math.atan2(mx - c1.pos.x, mz - c1.pos.z) : c1.def.spot.yaw;
      turnToward(c1, wantYaw, dt);
    }
  }
  /* ── 两个差事分开的"马厩人"（2026-11-02 老黄定的人设）────────────────────────
     老黄："马车到达后从车上下来一个新的马夫，但是瞬间就不见了" —— 真因就是下面这张
     白名单：'alight' 结束时车夫刚落地，状态一进 'alighted'/'wait' 他就不在名单里，
     同一帧被藏起来（客人在园里游玩的几分钟里，场上只剩常驻男仆）。
     现在人设拆清楚，两个人**正常同框**、各干各的：
       · 车夫（laborer）：只驾车。从进场到驶离**全程在场**（'alight'/'wait' 也不例外），
         客人下车后回车侧等，隔一会儿走到辕马头侧查缰/摸马具；上车段再回驾驶位。
       · 男仆（groom）：常驻马厩，喂马/刷马/接马牵缰，到访期间**一直可见**
         （以前为了"只留一个马夫"整段藏起，连喂马刷马都看不到）。
     两人靠号衣颜色（深靛 / 橄榄褐）区分，不再靠互相隐藏。 */
  {
    const coach = actorRef(VISIT.coachId), gm = actorRef('groom');
    if (coach && gm){
      const ST = VISCAR.state;
      /* 车已停进马厩院子（或正在离开的路上）就显示车夫；只在 'parked'（还没开演/已复位）
         与 'gone'（连人带车已隐去）藏他。 */
      const coachBusy = ST !== 'parked' && ST !== 'gone';
      coach.holder.visible = coachBusy;
      const playingNow = v.phase !== 'idle' && v.phase !== 'done' && v.phase !== 'homing';
      const gv = groomOnDuty(playingNow);
      if (gm.holder.visible !== gv){ gm.holder.visible = gv; markCasterBoxDirty(); renderer.shadowMap.needsUpdate = true; }
    }
  }

  /* 客人已走到马车边 → 开始上车（这一步与主人回堂并行，放在所有相位之前） */
  if (v.guestSent && VISCAR.state === 'wait' && guest.arrived && !guest.trip && !guest.ride){
    VISCAR.state = 'board'; VISCAR.t = 0;
    VISCAR.boardStarted = false; VISCAR.guestOn = false; VISCAR.coachOn = false;
    VISCAR.coachWalk = false;
    giveRoute(guest, [[guest.pos.x, guest.pos.z]], 0.3, 0);
  }

  if (v.phase === 'idle'){
    /* 等条件：白昼 + 无雨雪 + 车/人都就位。不满足时客人不出现（老黄："下雨下雪不出现"）。 */
    v.t += dt;
    if (v.t < 1.2) return;
    if (!visitWeatherOK()) return;
    if (!stableTravel()) return;
    /* 本场礼仪开关：开演这一刻抄一份（步行版恒全关，见 VISIT_POLICY 注释） */
    const car = v.mode !== 'walk';
    v.rite = { porter: car && !!VISIT_POLICY.porter, tea: car && !!VISIT_POLICY.tea,
               groomTake: car && !!VISIT_POLICY.groomTake };
    if (v.mode === 'walk'){
      guest.holder.visible = true;
      guest.def.stepUp = 0.70;
      /* 2026-10-29：步行版也走到**院门外**与主人见面（终点同 MEET_GUEST） */
      giveRoute(guest, [...STABLE_ROAD_PTS, [0.60, 25.60], MEET_GUEST], 0.58 * WALK_K, 0.55, 1.20);
      v.phase = 'stow'; v.t = 0;
      return;
    }
    if (!startVisit()) return;
    v.phase = 'carIn'; v.t = 0;
    return;
  }
  if (v.phase === 'carIn'){
    /* 车到门口停稳 → 马夫系马 → 客人下车（全部在 VISCAR 里），出到这里才放客人走路 */
    if (VISCAR.state === 'alighted'){
      guest.ride = null;
      /* ⚠️ 必须在这里翻到 wait：送客阶段的"客人走到车边就上车"只在 wait 上触发
         （tickVisit 顶部那段）。少了这一行，客人下车后状态永远停在 alighted ⇒
         上车/倒车/离场全都不发生 ⇒ wrap 一直等 VISCAR==='gone'，整场戏卡死。 */
      VISCAR.state = 'wait'; VISCAR.t = 0;
      /* 2026-10-29 老黄："客人在下车的同时主人就从主堂门口走到院子的正门外
         （石狮子旁边）恭候客人" —— 不再等客人走到门内，两个人同时出发。 */
      v.phase = 'stow'; v.t = 0;
      guest.def.stepUp = 0.70;
      giveRoute(guest, GUEST_ALIGHT, 0.58 * WALK_K, 0.55, 1.20);
      /* 礼仪：门房小跑去门口迎客、奉茶书童去月台西侧候场（与客人走石板路同时）。
         2026-11-04 老黄"主人和红衣孩童一起到门口迎接"：主人**不再等门房通报**，
         这里就直接出迎（stow）——两人一前一后出门，门房的迎客揖在 tickRiteBoy
         里与主人的出迎并行演。 */
      riteSendBoys(v);
    }
    return;
  }
  /* ── 迎客段（2026-11-04 重排）──────────────────────────────────────────────
     旧 await/usher/announce（客人到门外 → 门房入内通报主人 → 回岗 → 主人才出迎）
     整段停用：主人与门房**同帧出发**（carIn→stow），门房的迎客揖走并行状态机
     tickRiteBoy（RITE.b）。省一趟"入内通报+回岗"约 30s，且门房终于见得到客人。 */
  if (v.phase === 'stow'){
    /* 先把卷轴放下再迈步：手里还捧着卷轴就走，会看到卷轴"粘在手上跟着飘"。
       0.55s 是 SCROLL "放下"那一段的时长量级（卷轴在这里线性收到 0）。 */
    v.t += dt;
    if (v.t > 0.55){
      v.phase = 'gwalk'; v.t = 0;
      host.walkOff = false;
      host.waitT = 0.25;              // 起步前站一下（"我从堂前出来"）
      /* 桥北踏步一级实测 0.69m（docs §6），超出默认"一步"窗口 0.42 ⇒ 上坡方向
         取面窗口会拒绝台阶顶、"最近面"回落到地面 ⇒ 人从台阶里穿过去、沿桥底
         洼地走（S5 探针实测 floorY 一路 −0.5~−1.0）。迎客上坡与 S5 送客回程
         同一条路，这里放宽到 1.35（月洞门槛 0.22 也比门内地面高 0.64）。 */
      host.def.stepUp = 1.35;
      host.def.floorMax = 2.45;
      giveRoute(host, HOST_GREET_OUT_PTS, 0.86 * WALK_K, 0.15, 2.45);
      /* 2026-11-04：迎客版不再"门房回岗后主人晚 1.6s"——主人与门房同帧出发，
         门房小跑在前（1.1×WALK_K vs 0.86×WALK_K），同走出迎线不追尾。 */
      /* 两书童随主人离席，跑向井边与仕女玩（2026-10-26 缺陷3；
         2026-10-27 重定路径 — 用户："两个小孩子是直接趟着池子边缘过去的"）。
         旧路 z≈−5.2/−5.8 在池的**左瓣下缘**（池局部 y≈−8.2，世界 z≈−5.2）穿过水面。
         新路先沿主人进堂的踏跺上台（与 ENTER_PTS 同一组已验证的点），
         沿月台前缘（z≈−7.2，铺地顶面 1.30）向西，过月台西端下到草地，
         再沿草地北缘绕到井边 —— 全程在岸上，最近点也离开水面 0.6m 以上。
         ⚠️ floorMax 必须给 1.70：月台铺地是 1.30，旧的 1.20 会把铺地当"屋顶"拒掉，
            采样回落到地形 ⇒ 人会贴着池岸走（这正是一条"看起来像趟水"的成因）。 */
      const c1 = actorRef('child1'), c2 = actorRef('child2');
      /* 上台第一级 0.31 比默认 stepUp 0.42 只差一点，但实测旧值下两童**上不去**：
         followFloor 的窗口拒绝台阶顶、floorY 回落到平台下的地面（y≈−0.5），
         人就贴着池岸/钻进月台肚子里走。必须和主人进堂时一样把 stepUp 放到 1.35。 */
      if (c1) c1.def.stepUp = 1.35;
      if (c2) c2.def.stepUp = 1.35;
      /* ⚠️ 2026-10-27 第三改（老黄："不从水缸上面跳过去了，改成穿模直接过了"）：
         月台上**西侧水缸**在 (−3.7,−7.4)、半径 0.48；上一版沿 z=−7.2/−7.25 直着往西，
         正好从缸心穿过（c1 在 x=−3.7 处离缸心只有 0.2m）—— 画面上就是"人穿缸而过"。
         现在从缸**北侧**绕：−1.9 处折向 z≈−8.3（铺地 −9.2~−6.6 之内、离堂前 0.8m），
         过了 x=−5.3 再折回 z≈−7.2。绕行段离缸心 1.5m 以上，两个孩子的横向错开 0.25m。 */
      if (c1 && !v.rite.porter) giveRoute(c1, [
        /* 起点必须读 def.spot（2026-11-07）：写死旧坐标会让"去井边再回来"落回旧位，
           DEFS 里改过的 spot 就白改了（这正是第三次穿模的机制 —— 孩子实际站在
           改之前的 (1.79,−5.01)，而 DEFS 已经是新值）。 */
        [c1.def.spot.x, c1.def.spot.z],
        [0.0, -5.95], [-0.45, -6.3], [-0.45, -7.2],
        [-1.95, -7.35], [-2.35, -8.30], [-5.35, -8.30], [-5.75, -7.25],
        [-7.0, -7.15], [-10.5, -7.05], [-12.2, -6.85],
        [-15.0, -6.75], [-17.5, -6.85], [-18.6, -6.9], CHILD_WELL.c1,
      ], 1.05, 0.15, 1.70);
      if (c2 && !v.rite.tea) giveRoute(c2, [
        /* 同 c1：起点读 spot，别写死（2026-11-07） */
        [c2.def.spot.x, c2.def.spot.z],
        [0.0, -5.85], [0.45, -6.4], [0.45, -7.25],
        [-1.75, -7.45], [-2.15, -8.55], [-5.15, -8.55], [-5.55, -7.35],
        [-7.2, -7.3], [-10.7, -7.1], [-12.4, -6.9],
        [-15.2, -6.8], [-17.7, -6.9], [-18.8, -6.95], CHILD_WELL.c2,
      ], 1.05, 0.20, 1.70);
    }
    return;
  }
  if (v.phase === 'gwalk'){
    /* 两个人各自走同一段时间；先到的原地等。
       主人先到 ⇒ 转身看着客人沿石板路走来（恭候的姿态）。
       客人先到门外 ⇒ 面朝月洞门站定等主人（旧 await 的转身逻辑挪到这里：
       迎客版主人不再等通报，客人的"等待朝向"跟着主相位走）。 */
    if (host.arrived && !guest.arrived) turnToward(host, yawToOther(host, guest), dt);
    if (guest.arrived && !host.arrived) turnToward(guest, Math.atan2(-guest.pos.x, 22.5 - guest.pos.z), dt);
    if (host.arrived && guest.arrived){
      v.phase = 'face'; v.t = 0;
      /* 并排进园要跨 0.22 的门槛（门外平台 −0.36 ⇒ 门槛 +0.22 = 0.58）
         ⇒ "一步"窗口放到 0.80，到堂前 'hall' 再收回 0.42。 */
      host.def.stepUp = guest.def.stepUp = 0.80;
    }
    return;
  }
  if (v.phase === 'face'){
    v.t += dt;
    const dh = turnToward(host, yawToOther(host, guest), dt);
    const dg = turnToward(guest, yawToOther(guest, host), dt);
    /* 至少站 1.2s 再行礼：走到就拜读起来像"撞上去" */
    if (v.t > 1.2 && dh < 0.10 && dg < 0.10){ v.phase = 'bow'; v.t = 0; }
    return;
  }
  if (v.phase === 'bow'){
    v.t += dt;
    const t1 = BOW.in, t2 = BOW.in + BOW.hold, t3 = t2 + BOW.out;
    if (v.t < t1) v.bowW = ease01(v.t / BOW.in);
    else if (v.t < t2) v.bowW = 1;
    else if (v.t < t3) v.bowW = 1 - ease01((v.t - t2) / BOW.out);
    else {
      v.bowW = 0; v.phase = 'line'; v.t = 0;
      /* 礼毕立刻各自挪到"并排线"的起点：主人靠内（lat −gap）、客人靠外（+gap）。
         起点只给一个点 ⇒ tickRoute 的 once 分支走到就 arrived（不用另写一套到位判定）。
         2026-10-29：并排线从**院门外**起步（穿月洞门），不再是门内的 PAIR.pts。 */
      v.ptsH = offsetPath(MEET_PAIR_PTS, -PAIR.gap);
      v.ptsG = offsetPath(MEET_PAIR_PTS, PAIR.gap);
      v.path = pathTable(MEET_PAIR_PTS);
      giveRoute(host, [v.ptsH[0]], PAIR.speed, 0.25, 2.45);
      giveRoute(guest, [v.ptsG[0]], PAIR.speed, 0.55, 2.45);
    }
    turnToward(host, yawToOther(host, guest), dt);     // 转身没转完也继续对上
    turnToward(guest, yawToOther(guest, host), dt);
    return;
  }
  if (v.phase === 'line'){
    /* 两人都站到各自那条线上才一起起步（谁先到谁站着等）—— 否则会出现
       "客人已经走出去 2m、主人才刚迈第一步"这种不合礼数的画面。 */
    if (host.arrived && guest.arrived){
      v.phase = 'pair'; v.t = 0; v.s = 0;
      host.pairDrive = guest.pairDrive = true;
      /* 已经在各自线的起点（s=0）上稳住，起步不用再等 */
      host.waitT = guest.waitT = 0;
    }
    return;
  }
  if (v.phase === 'pair'){
    drivePair(v, host, guest, v.path, -PAIR.gap, PAIR.gap, dt,
      () => { v.phase = 'hall'; v.t = 0; });
    return;
  }
  /* hall：到堂前站定，站一口气再进门（S4）。保持末段朝向（都朝着堂），不再互指。 */
  if (v.phase === 'hall'){
    v.t += dt;
    if (v.t < 2.0) return;
    v.phase = 'enter'; v.t = 0;
    /* 上台阶：把"一步"的窗口临时放到 0.70（最后一级 0.62）；floorMax 抬到 2.0
       （堂内地坪/铺地 1.24~1.30，1.20 的旧上限会把月台当屋顶拒掉）。 */
    host.def.stepUp = guest.def.stepUp = 0.70;
    giveRoute(host, ENTER_PTS.host, 0.52 * WALK_K, 0.3, 2.0);
    giveRoute(guest, ENTER_PTS.guest, 0.52 * WALK_K, 0.45, 2.0);
    return;
  }
  if (v.phase === 'enter'){
    /* ── 2026-11-07 老黄："主客人进入和离开主堂的时候要先弯腰鞠躬才对" ──────────
       奉茶童子（child2）候在月台西侧，主客从他面前经过上台阶进堂 —— 他必须躬身相迎；
       喝完茶出堂时再躬一次。复用 BOW 全套（与前两次作揖同一条曲线，别造第二套）。
       ⚠️ 只在礼仪开（v.rite.tea）且童子已在候场位时触发；`riteGreetIn` 记**这一趟是否已行过礼**，
          每趟只拜一次（进出各一次），否则每帧重置会把礼重复触发。 */
    if (v.rite.tea && !v.riteGreetIn){
      const b = actorRef('child2');
      /* ⚠️ 判据只认 b.arrived（已到候场位）——**不能**再要求 !b.riteBusy：
         riteSendBoys 把它置 true 之后，只有 offer 相位（奉茶礼毕）才清回 false，
         而 enter 发生在那之前 ⇒ 加了这条就永远不触发（2026-11-07 首版实测：
         Chest.rotation.x 全程 ±0.016 的呼吸摆幅，礼一次没行）。
         这里要防的是"童子还在路上"，那件事 b.arrived 已经表达清楚了。 */
      if (b && b.arrived){
        v.riteGreetIn = true; v.greetT = 0; v.greetWho = b;
      }
    }
    if (v.riteGreetIn && v.greetT !== undefined){
      const b = v.greetWho;
      v.greetT += dt;
      if (b){
        /* 躬身方向对着主客（主客在童子的东侧走上台阶 ⇒ 朝向由 yawToOther 现算，
           拜完回正朝东 —— 与站岗姿态一致，不留下"歪着脖子"的收尾） */
        const yawP = yawToOther(b, host);
        turnToward(b, yawP, dt);
        b.tieTarget = true;                       // 拱手手位（同两位作揖：只动肘腕）
        b.riteBowW = 0.72 * riteBowCurve(v.greetT);
        if (v.greetT > RITE_BOW_T){
          b.riteBowW = 0; b.tieTarget = false;
          turnToward(b, Math.PI / 2, dt);
          v.greetT = undefined; v.greetWho = null;
        }
      }
    }
    if (host.arrived && guest.arrived){ v.phase = 'seat'; v.t = 0; }
    return;
  }
  if (v.phase === 'seat'){
    let done = 0;
    for (const [a, sxy] of [[host, SEAT.host], [guest, SEAT.guest]]){
      if (seatOne(a, sxy, dt)) done++;
    }
    if (done === 2){
      v.phase = 'tea'; v.t = 0;
      /* 四改（老黄："为什么只有主人有茶，客人就没有茶？"）：客人也有一盏，与主人同款 */
      if (!guest.cup) guest.cup = makeTeaCup(guest.holder);
      const b = v.rite.tea ? actorRef('child2') : null;
      if (b){
        /* 礼仪·奉茶：书童端盏入堂（盏用 16a 的程序化茶盏，与主人那只同款） */
        v.phase = 'serve'; v.t = 0;
        if (!b.riteCup) b.riteCup = makeTeaCup(b.holder);
        b.riteCupOn = true;
        b.tieTarget = true;                       // 端盏：握缰那套只动肘腕的手位（两前臂抬平）
        b.def.stepUp = 0.70;                      // 月台 → 中开间门槛 +0.24 → 堂内地坪
        giveRoute(b, RITE_PTS.teaIn, 0.80, 0.25, 2.0);
      }
    }
    return;
  }
  /* ── 礼仪·奉茶（2026-10-31）────────────────────────────────────────────────
     serve  书童从月台西侧端盏入中开间，走到两把太师椅之间、椅前 0.60m（主左客右，到两人各 1.48m）
     offer  转身面向两人 → 俯身（BOW 时序、前俯 ×0.7）→ 礼到一半盏递出（书童手里的盏收起，
            主人那只盏在 'tea' 里举起来）→ 起身、退回候场位（与主人举盏并行）
     之后接原来的 'tea'（主人举盏）→ 'sit'。 */
  if (v.phase === 'serve'){
    const b = actorRef('child2');
    if (b.arrived){ v.phase = 'offer'; v.t = 0; v.rt = -1; }
    return;
  }
  if (v.phase === 'offer'){
    v.t += dt;
    const b = actorRef('child2');
    const d = turnToward(b, Math.PI, dt);
    if (v.rt < 0){
      if (v.t > 0.3 && d < 0.10) v.rt = 0;
    } else {
      v.rt += dt;
      b.riteBowW = 0.70 * riteBowCurve(v.rt);
      if (v.rt > BOW.in + BOW.hold * 0.5) b.riteCupOn = false;
      if (v.rt > RITE_BOW_T){
        b.riteBowW = 0; b.tieTarget = false;
        /* 退回候场位后仍面朝**东**（同 riteSendBoys，2026-11-07 统一成 +π/2） */
        giveRoute(b, RITE_PTS.teaBack, 0.80, 0.3, 2.0, Math.PI / 2);
        v.phase = 'tea'; v.t = 0;
      }
    }
    return;
  }
  if (v.phase === 'tea'){
    /* 主人举盏到胸前（TEA_ARM 的 lift 那一档，见 §3 第 7 条：这套骨架到不了嘴边），
       客人晚 0.6s 也举盏（2026-12-10 四改）。举 1.2s 到位、停 4.5s 再放下。 */
    v.t += dt;
    const w = v.t < 1.2 ? ease01(v.t / 1.2) : (v.t < 5.7 ? 1 : Math.max(0, 1 - (v.t - 5.7) / 1.0));
    host.offerW = 0.88 * w;
    /* 客人晚主人 0.6s 举盏（主人先请、客人随之），同一时刻放下 */
    const tg = v.t - 0.6;
    guest.offerW = tg <= 0 ? 0 : 0.88 * (tg < 1.2 ? ease01(tg / 1.2) : w);
    if (v.t > 6.7){ host.offerW = 0; guest.offerW = 0; v.phase = 'sit'; v.t = 0; }
    return;
  }
  /* ── 叙话 → 起身 → 出堂 → 游园（2026-10-23 改成"先喝茶谈事、再游园、再送客"）── */
  if (v.phase === 'sit'){
    v.t += dt;
    if (v.t > 10){
      v.phase = 'rise'; v.t = 0;
      host.sitTarget = guest.sitTarget = 0;
      /* 起身时把"脚底钉在地坪"交还给踏面采样：先写 floorY=地坪，
         否则 seatY 一清空、floorY 还停在椅面 1.755 ⇒ 人会被抬起来约 45cm。 */
      for (const a of [host, guest]){
        a.floorY = SEAT.floor; a.floorDone = true; a.seatY = undefined;
      }
      /* 出堂一路向下（唯一的上坎是门槛 +0.24，默认窗口 0.42 够），
         把 S4 进门临时放宽的 stepUp 收回。 */
      /* 2026-12-10：太师椅座面降到地坪 +0.415（见 04-buildings CHAIR_DROP），已落进默认 0.42 的
         "一步"窗口 ⇒ 起身滑出椅前这段若用 0.42，踏面采样会把座面当台阶、人被抬上椅面。
         起身段收到 0.30（堂内只有门槛 +0.24 要跨），出堂开走时再放回 0.42（见 'rise' 末尾）。 */
      host.def.stepUp = guest.def.stepUp = 0.30;
    }
    return;
  }
  if (v.phase === 'rise'){
    /* 边起边移（2026-11-03 老黄"站起来的时候从椅子面板中穿过"）：旧逻辑只降 sitW，
       人钉在椅心站直 —— 座面 1.75、地面 1.24，站姿髋高 ≈2.06 ⇒ 双腿正好横插在座面
       里，然后从椅子正上方直线走出去（第二段穿扶手/前缘）。起身的同一时间把人往
       椅前站定位（SEAT.frontZ）平移，臀部离座那一刻人已站到座面前缘之外；moved=0
       不播步态（与 seatOne 退半步同一套"滑移"做法）。**2.4 → 1.2 m/s（2026-11-07）**：
       2.4 是按"≈0.43s 内走完 1.05m"扣的，但 actor-replay-unit 的"出堂不跳位"红线是
       每 0.4s 采样帧位移 ≤0.5m ⇒ 2.4×0.4 = 0.96m，**这条滑移天然踩线**，以前只是
       采样点没恰好落在滑移帧上。本次改 child1 站位让整场时序漂了 0.4s，就正好踩上。
       降到 1.0m/s（0.4s = 0.40m，离 0.5 红线留 20% 余量）——
       仍然是一次利落的起身，不再赌采样相位。 */
    const pushFront = (a) => {
      const d = SEAT.frontZ - a.pos.z;
      if (d > 0.005){
        const k = Math.min(1, (1.0 * dt) / d);
        a.pos.z += d * k;
        a.moved = 0;
        a.moveW = approach(a.moveW, 0, dt / 0.3);
      }
    };
    pushFront(host); pushFront(guest);
    if (host.sitW <= 0.06 && guest.sitW <= 0.06){
      v.phase = 'exit'; v.t = 0;
      host.def.stepUp = guest.def.stepUp = 0.42;   // 已站到椅前 1m 外（SEAT.frontZ），座面不在采样范围内
      giveRoute(host, EXIT_PTS.host, 0.52 * WALK_K, 0.25, 2.0);
      giveRoute(guest, EXIT_PTS.guest, 0.52 * WALK_K, 0.45, 2.0);
    }
    return;
  }
  if (v.phase === 'exit'){
    /* 2026-11-07 老黄："离开主堂的时候要先弯腰鞠躬" —— 同 enter 那段，一趟一次。
       主客从堂里倒走出来、经过候场的奉茶童子面前，童子躬身恭送。 */
    if (v.rite.tea && !v.riteGreetOut){
      const b = actorRef('child2');
      /* 同 enter：只认 arrived，不查 riteBusy（理由见 enter 那段） */
      if (b && b.arrived){
        v.riteGreetOut = true; v.greetOutT = 0; v.greetOutWho = b;
      }
    }
    if (v.riteGreetOut && v.greetOutT !== undefined){
      const b = v.greetOutWho;
      v.greetOutT += dt;
      if (b){
        turnToward(b, yawToOther(b, host), dt);
        b.tieTarget = true;
        b.riteBowW = 0.72 * riteBowCurve(v.greetOutT);
        if (v.greetOutT > RITE_BOW_T){
          b.riteBowW = 0; b.tieTarget = false;
          turnToward(b, Math.PI / 2, dt);       // 回正朝东（站岗姿态）
          v.greetOutT = undefined; v.greetOutWho = null;
        }
      }
    }
    if (host.arrived && guest.arrived){
      if (v.mode === 'walk'){
        /* 旧版直接并排回门内再送客（保留给 ?visit=walk 的回归用） */
        v.phase = 'eline'; v.t = 0;
        v.eptsH = offsetPath(ESCORT.pts, ESCORT.hostLat);
        v.eptsG = offsetPath(ESCORT.pts, ESCORT.guestLat);
        v.epath = pathTable(ESCORT.pts);
        host.def.stepUp = guest.def.stepUp = 1.35;
        giveRoute(host, [v.eptsH[0]], PAIR.speed, 0.25, 2.45);
        giveRoute(guest, [v.eptsG[0]], PAIR.speed, 0.55, 2.45);
      } else {
        v.phase = 'tourgo'; v.t = 0;
      }
    }
    return;
  }
  /* 步行版的并排回门（?visit=walk 专用；马车版走下面的 tourgo/tour 单列游园）。
     ⚠️ 这两段是 S3 的既有实现，**不能因为加了游园分支就删** —— 删了以后
     walk 版会在 exit 之后停在 eline 上没有分支接手（2026-10-24 实测：
     相位链断在 300.7@eline，整场戏不往下走）。 */
  if (v.phase === 'eline'){
    if (host.arrived && guest.arrived){
      v.phase = 'epair'; v.t = 0; v.s = 0;
      host.pairDrive = guest.pairDrive = true;
      host.waitT = guest.waitT = 0;
    }
    return;
  }
  if (v.phase === 'epair'){
    drivePair(v, host, guest, v.epath, ESCORT.hostLat, ESCORT.guestLat, dt,
      () => { v.phase = 'eface'; v.t = 0; });
    return;
  }
  if (v.phase === 'tourgo'){
    if (v.t === 0){
      v.t = 1;                                // 只在进入本相位时安排一次入线
      v.tourPath = buildTourPath();
      v.tourS = TOUR.gap;
      host.def.stepUp = guest.def.stepUp = 1.35;   // 桥北/桥南各有一级 0.69m
      host.def.floorMax = guest.def.floorMax = 2.45;
      const startHost = pathAt(v.tourPath, TOUR.gap), startGuest = pathAt(v.tourPath, 0);
      giveRoute(host, [[startHost.x, startHost.z]], TOUR.speed, 0, 2.45);
      giveRoute(guest, [[startGuest.x, startGuest.z]], TOUR.speed, 0, 2.45);
      return;
    }
    if (!host.arrived || !guest.arrived) return;  // 两人先走到各自起点，再交给弧长驱动
    /* ⚠️⚠️ 2026-10-27 修（老黄截图 2/3"游园与送客的路线全是穿模"）：
       这里必须把 pairDrive 置 **true** —— 位置由 driveTour 按弧长直接写，
       而 tickRoute 在"没有路线"时第一件事就是 `a.moved = 0`（它跑在 tickVisit 之后）。
       踏面采样（advance 里）的节流条件是 `a.moved > 1e-4`，被清零 ⇒ **采样式彻底停摆**，
       floorY 从开演那一刻起冻住：
         · 游园段实测 floorY 全程 = −0.18（开演时脚下的草地高度），
           人从堂前一路"平移"到拱桥肚子里（桥面 2.10，人在 −0.18，差 2.3m），
           过桥面时整段从桥拱内部穿过去；
         · 走到桥南石台（1.302）时人还沉在 −0.18，就是截图 3 那种"半截身子埋进石台"。
       pairDrive = true 让 tickRoute 在函数**第一行**就 return（不碰 moved / moveW），
       于是 driveTour 写的位移与 moveW 都能活到采样块 —— 与并排段（S3）同一条口径。
       ⚠️ 游园结束时必须在 driveTour 里把它放回 false，否则后面的 hostback 给路线也走不动
          （tickRoute 永远早退）。 */
    host.pairDrive = guest.pairDrive = true;
    host.arrived = guest.arrived = false;
    host.walkOff = guest.walkOff = true;
    host.moveW = guest.moveW = 0;
    v.phase = 'tour'; v.t = 0;
    return;
  }
  if (v.phase === 'tour'){ driveTour(dt); return; }
  if (v.phase === 'eface'){
    host.def.stepUp = guest.def.stepUp = 0.42;       // 游园结束，收回上桥的宽窗口
    v.t += dt;
    const dh = turnToward(host, yawToOther(host, guest), dt);
    const dg = turnToward(guest, yawToOther(guest, host), dt);
    /* 至少站 1.2s 再行礼（同 S2 face：走到就拜读起来像"撞上去"） */
    if (v.t > 1.2 && dh < 0.10 && dg < 0.10){ v.phase = 'ebow'; v.t = 0; }
    return;
  }
  if (v.phase === 'ebow'){
    v.t += dt;
    const t1 = BOW.in, t2 = BOW.in + BOW.hold, t3 = t2 + BOW.out;
    if (v.t < t1) v.bowW = ease01(v.t / BOW.in);
    else if (v.t < t2) v.bowW = 1;
    else if (v.t < t3) v.bowW = 1 - ease01((v.t - t2) / BOW.out);
    else {
      v.bowW = 0; v.phase = 'wave'; v.t = 0; v.waveW = 0;
      /* 作完揖就开始挥手送别：主人在门外举右手，客人同帧沿石板路回马车。 */
      v.guestSent = true;
      guest.def.stepUp = 0.70;
      giveRoute(guest, GUEST_BACK_PTS, 0.58 * WALK_K, 0.45, 1.20);
    }
    turnToward(host, yawToOther(host, guest), dt);     // 转身没转完也继续对上
    turnToward(guest, yawToOther(guest, host), dt);
    return;
  }
  if (v.phase === 'wave'){
    /* 挥手送别（2026-10-29 老黄："作揖并挥手（右手举过头顶做再见的动作）送别客人"）：
       0.45s 举起来 → 摆 4 秒（WAVE.freq 5.2rad/s ≈ 0.83Hz，4 秒约 3.3 个来回）
       → 0.55s 放下。客人这时已经在往马车走，主人原地小幅转身目送。 */
    v.t += dt;
    v.waveW = v.t < 0.45 ? ease01(v.t / 0.45)
             : (v.t > 4.60 ? Math.max(0, 1 - (v.t - 4.60) / 0.55) : 1);
    if (guest.holder.visible && guest.pos) turnToward(host, yawToOther(host, guest), dt * 0.6);
    if (v.t > 5.15){
      v.waveW = 0;
      v.phase = 'topav'; v.t = 0;
      /* 回水榭：门外 → 月洞门 → 池南/假山东侧 → 廊道南端 → 水榭南门台阶（1.35 宽窗口） */
      host.def.stepUp = 1.35;
      host.def.floorMax = 2.45;
      giveRoute(host, HOST_PAVILION_PTS, 0.86 * WALK_K, 0.15, 2.45);
    }
    return;
  }
  if (v.phase === 'topav'){
    if (host.arrived){
      /* 已经站在抚琴人旁边：转身面向他，然后一直听（不再动） */
      v.phase = 'listen'; v.t = 0;
      v.hostAtQin = true;
      host.def.stepUp = 0.55;
      host.def.floorMax = 2.0;
    }
    return;
  }
  if (v.phase === 'listen'){
    v.t += dt;
    const q = actorRef('qin');
    if (q) turnToward(host, yawToOther(host, q), dt);
    /* 站在那儿听到马车离场；车走了就收尾（'done' 里他继续站着听，不再移动） */
    if (v.mode === 'walk' || VISCAR.state === 'gone'){
      v.phase = 'wrap'; v.t = 0; v.wrapWarned = 0;
    }
    return;
  }
  /* wrap：主人站到抚琴人旁边、马车已离开（或 walk 版无马车）才收尾 */
  if (v.phase === 'wrap'){
    if (v.hostAtQin && (v.mode === 'walk' || VISCAR.state === 'gone')){
      v.phase = 'done'; v.t = 0;
      return;
    }
    /* 超时兜底（2026-10-24）：这一相位只等 VISCAR.state === 'gone'，而那条链
       （客人走到车边 → 马夫走到车夫位 → 跨上车 → 倒车 → 调头 → 离场）任何一环卡住，
       整场戏就**永久停在 wrap**、再也不重播，而且画面上什么都不报。
       至少让它可诊断：每 30s 打一条 warn（带卡在哪一步）；超过 180s 且主人已坐好就强制收尾
       （resetVisit 会把车/人全部复位 ⇒ 下一场从干净状态重演，比永久卡死好）。 */
    v.t += dt;
    if (!v.wrapWarned || v.t - v.wrapWarned > 30){
      v.wrapWarned = v.t;
      console.warn('[visit] wrap 等待超时 ' + v.t.toFixed(0) + 's：hostAtQin=' + !!v.hostAtQin +
                   ' car=' + VISCAR.state + '/leg=' + (VISCAR.leg || '-') +
                   ' guestOn=' + !!VISCAR.guestOn + ' coachOn=' + !!VISCAR.coachOn +
                   ' guestArrived=' + !!guest.arrived);
    }
    if (v.t > 180 && (v.hostAtQin || v.t > 240)){
      /* 2026-10-30：240s 后不再要求 hostAtQin —— 主人自己卡死的场合也要能收尾
         （见 tickVisit 顶部的全场看门狗注释；这里把 wrap 自己的兜底补全）。 */
      console.warn('[visit] wrap 超 180s 仍未见到车离场 ⇒ 强制进入 done（复位后重演）');
      v.phase = 'done'; v.t = 0;
    }
    return;
  }
  /* done：这一场结束。冷却 45s 后复位重播（老黄："可重播"）。
     ⚠️ 刻意的"终态停留"没有了：复位由 resetVisit 做，条件不满足时下一场会停在 idle
        （客人不出现），满足时自动再演一遍。
     ⚠️ 冷却 8s 太短：整场戏约 9 分半，客人刚送走 8 秒又拉来一位，读起来像"卡带循环"，
        而且整场的收尾画面（主人坐回椅子、客人上车走远）只留 8 秒就复位。45s 是"一场结束
        歇一会儿"的量级，也给验收探针留出取终态的时间。 */
  if (v.phase === 'done'){
    v.t += dt;
    if (v.t > 45){
      if (VISIT_POLICY.walkback && homingStart()){ v.phase = 'homing'; v.t = 0; }
      else resetVisit();
    }
    return;
  }
  /* homing：走回原位（见 homingStart）。全员到位或超时 ⇒ homingFinish → resetVisit → idle */
  if (v.phase === 'homing'){
    v.t += dt;
    if (homingTick(dt)) homingFinish();
  }
}

/* 一次完整更新（时钟由调用方推进）—— tickActors 与探针的 actorStep 共用同一份，
   避免探针里再抄一遍步态口径（抄一遍 = 改产品时两边悄悄分家）。 */
/* _avoidReveal.some(r => r.o === holder) 的无闭包版 */
function pendingRevealOf(holder){
  for (let i = 0; i < _avoidReveal.length; i++) if (_avoidReveal[i].o === holder) return true;
  return false;
}

/* ── 人物可见性（2026-11-07）─────────────────────────────────────────────────
   返回该角色此刻**应该**是 visible 还是隐藏；null = 本函数不管（交给别人）。
   规则见 advance() 里的调用点注释。要点：
     · 到访演员在本场戏没结束前恒可见（戏在演，人不能半路消失）；
     · 灯会 / 烟花开着 ⇒ 夜里也有人（老黄指定的豁免）；
     · 其余按 def.hours 时段（缺省白昼 6~18），再加老口径的恶劣天气门。
   ⚠️ 这是纯函数式判定，**不写任何状态** —— 写 visible 的收口在 advance() 里那一处，
      否则"谁写了 visible"又变成两处互相覆盖（同 08b WATCHERS 的教训）。 */
const DEFAULT_HOURS = [6.0, 18.0];
/* 到访戏在用的人：戏在演 ⇒ 恒可见（演出不能半路消失）；戏散场后按普通人物时段表走。
   ⚠️⚠️ 2026-11-07 首版把 guest/laborer 也放进来，结果 actor-replay-unit 报
      "单帧可见位移 62~66m"：resetVisit 明确写了 `guest.holder.visible = false` /
      `coach.holder.visible = false`（这两位**只在到访时出场**，复位后必须藏起来），
      而本函数在 idle 时按白昼时段给他们返回 true ⇒ 正好在"瞬移回原位"那一帧被显示出来，
      门禁把它算成一次可见的闪回。规矩：**他们俩的可见性只归 VISIT 状态机管，本函数不碰。 */
const VISIT_IDS = new Set(['scholar', 'child1', 'child2']);
/* 只由到访/马厩状态机开/关的角色（本函数永远返回 null，不干预）
   ⚠️ groom 是常驻马夫，但它的显隐由 setGroomVisible() 那一套与"车夫退场"联动
      （见 resetVisit 的 setGroomVisible(true)）——昼夜门控再加一手就会两边打架。 */
const VISIT_ONLY_IDS = new Set(['guest', 'laborer', 'groom']);
function actorVisibleNow(a){
  const env = ENV_REF.env;
  if (!env) return null;                       // 12-env 还没发布 ⇒ 不猜，保持原状
  const def = a.def;
  /* 探针专用逃生门（2026-11-07）：festival-lanterns-guard 的"灯会 draw calls 增量"判据
     要求两态只差灯会层，而昼夜门控会让夜里的人物在一态出现、另一态消失
     （实测把增量从 +10 推到 +109）。探针置 HOOKS.pinPeopleHidden = true 后一律隐藏。
     ⚠️ 只给探针用，产品路径永不设置它。 */
  if (HOOKS.pinPeopleHidden) return false;
  if (VISIT_ONLY_IDS.has(def.id)) return null;
  /* ① 到访演员：戏在演（phase 不是 idle）⇒ 恒可见；散场后按普通人物处理。 */
  const playing = VISIT.phase !== 'idle' && VISIT.phase !== 'done' && VISIT.phase !== 'homing';
  if (VISIT_IDS.has(def.id) && playing) return true;
  /* 抚琴人是"听琴"这一幕的对手戏（2026-11-24 · 批次 3）：主人回水榭站到他身边（hostAtQin）
     之后若入夜，旧规则把抚琴人按白昼时段收走，主人仍面朝空凳"听琴"直到散场
     （仿真 outputs/_diag/visit-night-20261124.mjs listen 150：入夜帧 qin 隐藏、scholar 仍在 QIN_STAND）。
     戏在演且主人已在琴边 ⇒ 抚琴人随戏可见；散场（done）后与主人一同按时段收工。 */
  if (def.id === 'qin' && playing && VISIT.hostAtQin) return true;
  /* 花圃赏花（夫人 / 丫鬟）：季节 × 晴天 × 时辰，三条全满足才出来；灯会 / 烟花不豁免（夜里不去花圃）。 */
  if (def.gardenHours){
    const wins = def.gardenHours[env.season];
    if (!wins || env.weather !== 'clear') return false;
    return wins.some(([h0, h1]) => env.hour >= h0 && env.hour < h1);
  }
  /* ② 灯会 / 烟花：夜里的豁免。
     2026-12-10 复核：豁免只到 **23:00**（灯会/烟花是"夜游"，不是通宵）——原口径下凌晨 1 点、
     5 点灯会开着，对弈的人仍在石桌下棋、仕女仍在井边汲水。 */
  const festivalOn = (!!env.festival || (HOOKS.fireworksOn && HOOKS.fireworksOn()))
                     && (env.hour >= 17.0 && env.hour < 23.0);
  /* ③ 各人时段（def.hours 优先；lady 沿用 LADY_SCHEDULE；其余白昼 6~18） */
  let h0, h1;
  if (def.hours){ [h0, h1] = def.hours; }
  else if (def.id === 'lady'){ h0 = LADY_SCHEDULE.h0; h1 = LADY_SCHEDULE.h1; }
  else { [h0, h1] = DEFAULT_HOURS; }
  const { hour, weather } = env;
  const inHours = hour >= h0 && hour < h1;
  /* 过了时段但灯会/烟花开着 ⇒ 出来看热闹（这正是老黄要的那个例外） */
  if (!inHours && !festivalOn) return false;
  /* 恶劣天气：暴雨/大雪/雨夹雪时收工回家（沿用 lady 的原口径）。灯会/烟花不豁免这一条
     —— 雨里没人站在院子里看灯。 */
  if (weather === 'storm' || weather === 'snow' || weather === 'winterrain') return false;
  /* 2026-12-10 复核（老黄："再次复核不同场景下的人物出现状态"）：
     ① 「电闪雷鸣」(thunder) 漏在门外 —— 雷雨天全园人照旧站在草坪上/石桌边，与狂风暴雨同档收工；
     ② 「细雨」(drizzle) 时**露天**的人收起：草坪读书的先生、石桌对弈的两人、井边仕女、
        堂前草坪侍立的两童子。有顶的照旧：水榭抚琴人、马厩男仆（另有门控）、游廊夜步者（08b）。 */
  if (weather === 'thunder') return false;
  if (weather === 'drizzle' && OPEN_AIR_IDS.has(def.id)) return false;
  return true;
}
/* 露天站位/坐位的人（细雨天收起；见 actorVisibleNow 末段）。 */
const OPEN_AIR_IDS = new Set(['scholar', 'lady', 'go1', 'go2', 'child1', 'child2']);
/* 常驻马夫的当值时段（2026-12-10）：旧逻辑在 tickVisit 里**每帧**写 groom 可见 ⇒ 凌晨 1 点、
   暴风雪里他也站在马厩院里。到访戏在演时恒可见（接马/牵缰是戏的一部分）；否则
   5:30~19:30 当值（马厩活计比园中人早起晚收），狂风暴雨/雷雨进屋。下雪照常（马要喂）。 */
const GROOM_HOURS = [5.5, 19.5];
function groomOnDuty(playing){
  if (playing) return true;
  const env = ENV_REF.env;
  if (!env) return true;
  if (HOOKS.pinPeopleHidden) return false;
  if (!(env.hour >= GROOM_HOURS[0] && env.hour < GROOM_HOURS[1])) return false;
  return !(env.weather === 'storm' || env.weather === 'thunder');
}
/* 到访中途"天变"（2026-12-10）：开演条件只在 idle 时查，一旦开演就演到底 ⇒ 下午开演、
   用户把时辰拖到半夜或换成暴风雪，客人/车夫仍在园里喝茶游园，凌晨 1 点也在。
   判据比开演宽（不因细雨或黄昏余晖打断）：天黑透（日落 +0.75h 之后、日出 −0.5h 之前）或
   狂风暴雨/雷雨/大雪/雨夹雪 ⇒ 连续 1.5s 后整场复位（客人与车隐去、主人回原位，走 resetVisit
   原有的避镜头延时复亮）。之后 idle 照常等条件满足再开演。 */
const VISIT_ABORT_HOLD = 1.5;
function visitMustAbort(){
  const env = ENV_REF.env;
  if (!env) return false;
  const w = env.weather;
  if (w === 'storm' || w === 'thunder' || w === 'snow' || w === 'winterrain') return true;
  const h = env.hour;
  if (!Number.isFinite(env.doy)) return false;
  const { sunrise, sunset } = sunTimes(env.doy);
  return h > sunset + 0.75 || h < sunrise - 0.5;
}

/* 暖机彩排帧专用（2026-12-08）：按当前时段把人物显隐一次摆好，让彩排帧编到的 program
   与 animate 首帧一致，避免首帧因人物显隐翻转再编一批。
   口径与 tick 里的显隐段完全一致（值变了才写、跳过延时复亮名单）；
   不推进 _t、不走路由，也不置 shadowMap.needsUpdate（彩排帧紧接着自己会置）。 */
export function prewarmActors(){
  let changed = false;
  for (const a of ACTORS){
    const vis = actorVisibleNow(a);
    if (vis === null || pendingRevealOf(a.holder)) continue;
    if (a.holder.visible !== vis){ a.holder.visible = vis; changed = true; }
  }
  if (changed) markCasterBoxDirty();
  return changed;
}

/* 暖机彩排帧专用（2026-12-08 · 第二步）：advance() 里没有懒建对象，首帧卡顿来自道具/blob
   首次 visible=true 和 castShadow 翻转引出的新 program。这里在彩排帧前把它们临时全开，
   让彩排帧的 composer.render 一并编到（不能用 renderer.compile，见 11-loop 暖机段注释）。
   ⚠️ 不调 advance()、不推进 _t、不碰 det()/随机数；返回 restore()，调用方须在 finally 里调，
   visible 与 castShadow 逐个原样还回。RITE.bucket 是 3071 行懒建的，暖机时可能为 null。
   renderer / camera 由 11-loop 传入（camera 目前只做接口预留）。
   ⚠️ 局限（2026-12-09 评审 #5）：只开道具自身 visible；当时段不在场的人物（holder 隐藏）下的道具
   仍编不到 ⇒ 实际收益小于"全部道具预编译"。刻意不临时开 holder：会让不在场人物进彩排帧、改阴影包围盒。 */
export function prewarmActorProps(rdr, cam){
  void cam;
  const objs = [];
  for (const a of ACTORS){
    for (const o of [a.blob, a.riteCup, a.cup, a.brush, a.scroll, a.hay, a.riteBucket]) if (o) objs.push(o);
  }
  if (RITE.bucket) objs.push(RITE.bucket);
  const savedVis = objs.map(o => o.visible);
  const savedCast = ACTORS.map(a => (a.meshes || []).map(m => m.castShadow));
  try {
    for (const o of objs) o.visible = true;
    for (const a of ACTORS) for (const m of (a.meshes || [])) m.castShadow = true;
    markCasterBoxDirty();
    if (rdr) rdr.shadowMap.needsUpdate = true;
  } catch (e){
    restore();
    throw e;
  }
  function restore(){
    for (let i = 0; i < objs.length; i++) objs[i].visible = savedVis[i];
    ACTORS.forEach((a, i) => (a.meshes || []).forEach((m, j) => { m.castShadow = savedCast[i][j]; }));
    markCasterBoxDirty();
    if (rdr) rdr.shadowMap.needsUpdate = true;
  }
  return restore;
}

/* 马夫杂役的三个小工具（2026-11-24 · 第 5 批）：原是 advance() 里每帧新建的闭包（捕获 a / dt / H3），
   改成模块函数，参数经 _grA / _grDt / _grH 传入 —— 只在马夫那一轮演员迭代里设、用，无嵌套。 */
let _grA = null, _grDt = 0, _grH = null;
function groomDistTo(g){ const a = _grA; return g ? Math.hypot(a.pos.x - g[0], a.pos.z - g[1]) : 0; }
function groomFaceTo(g){ const a = _grA; if (g) turnToward(a, Math.atan2(g[0] - a.pos.x, g[1] - a.pos.z), _grDt); }
/* 走向一个"会动的目标"（原注释见 advance() 马夫段）。 */
function groomGoTo(g, spd, tol){
  const a = _grA, dt = _grDt, H3 = _grH;
  if (!g) return false;
  a._goalT = (a._goalT || 0) + dt;
  a._replanT = (a._replanT || 0) + dt;
  const d0 = groomDistTo(g);
  if (d0 <= tol){ a._goalKey = null; a._goalT = 0; a.walkOff = true; return true; }
  /* 目标键：原来每帧拼一次 toFixed 串。键只是 g 两个坐标的函数 ⇒ 坐标没变就沿用上次的串（逐字相同）。 */
  if (g[0] !== a._goalG0 || g[1] !== a._goalG1 || a._goalKeyStr === undefined){
    a._goalG0 = g[0]; a._goalG1 = g[1]; a._goalKeyStr = g[0].toFixed(2) + ',' + g[1].toFixed(2);
  }
  const key = a._goalKeyStr;
  if (a._goalKey !== key || a._replanT > 1.2){
    const isNew = a._goalKey !== key;
    a._goalKey = key; a._replanT = 0;
    if (isNew){ a._goalT = 0; a._goalD = d0; }
    routeToHorse(a, g, H3, spd);
  }
  const budget = Math.max(6, (a._goalD || d0) / Math.max(0.15, spd) * 1.8 + 3);
  if (a._goalT > budget){
    a._goalKey = null; a._goalT = 0; a.walkOff = true;
    if (window.__groomRouteTrace) console.warn('[groom] 目标暂时不可达，等待重试：' + JSON.stringify(g));
    return false;
  }
  return false;
}

function skirtIdent(v){ return v; }
/* 刷马的下一次间歇（原 advance() 里的 nextWait 闭包）：读 _nwA / _nwEv，刷马段开头写入。 */
let _nwA = null, _nwEv = null;
function brushNextWait(){ const a = _nwA, ev = _nwEv; return ev[0] + (ev[1] - ev[0]) * det(a.brushN++ + a.phase * 11.3); }
function advance(dt){
  /* 记下"推进前的位置"：踏面采样的节流要判这一帧到底走没走。
     ⚠️ 不能只看 a.moved —— 各写入方语义不一（tickRoute 在"没有路线/已到站"时会把它清零，
     而游园段的位置是 tickVisit → driveTour 写的，清零点在写之后 ⇒ 采样会整段停摆，
     2026-10-27 的"游园穿模"就是这么来的）。这里直接用真实位移兜底。 */
  for (const a of ACTORS){ a._px = a.pos.x; a._pz = a.pos.z; }
  tickVisit(dt);
  tickSwingDirector(dt);
  const q = _poseQ;            // 裙骨段直接用；_poseE 由 setS 写
  for (const a of ACTORS){
    /* ── 人物可见性门控（2026-11-07 老黄："夜间人物应该都休息了，不出现；只有灯会和烟花
       的场景夜间才出现人物"）────────────────────────────────────────────────
       旧版只有 lady（井边仕女）一个人有时段门控，其余 10 位 GLB 人物**昼夜常驻**：
       夜景 21:42 的实拍里，园子里站着 11 个人在雪里聊天，逻辑上不成立。
       新规则（按优先级）：
         ① 到访演员（host/guest/laborer/groom + 两个童子在礼仪期）由 VISIT 状态机自己管
            —— 戏在演就必须看得见，不参与昼夜门控（否则客人会在半路消失）。
         ② 灯会（ENV.festival）或烟花（fireworksState().on）开着 ⇒ 夜里也有人看灯/看花，
            这是老黄指定的豁免。
         ③ 其余情况：按各人的 def.hours 时段表（缺省 = 白昼 6~18）决定，夜里收工回家。
       都走同一条"值变了才写"的路径，避免每帧无谓地翻 visible（会连带 shadowMap 重算）。 */
    /* 2026-11-10 · 避镜头延时复亮被昼夜门控抢回（事故记录 → 当日已修）：
       resetVisit 把主人藏进 _avoidReveal 等 0.9s 再亮，但复位后 phase 已是 idle ⇒
       这一位落到③白昼时段规则，同一帧就被写回 visible=true，等于"藏了 0 毫秒"，
       近景里仍旧闪现（actor-tick-unit「主人近镜头复位时先隐藏，再按延时恢复」长期红）。
       复亮的所有权归计时器：进了名单的对象，这一路不写它。 */
    const vis = actorVisibleNow(a);
    const pendingReveal = pendingRevealOf(a.holder);
    if (vis !== null && !pendingReveal && a.holder.visible !== vis){
      a.holder.visible = vis;
      markCasterBoxDirty();
      renderer.shadowMap.needsUpdate = true;
    }
    tickRoute(a, dt);
    /* 上车/下车：一段纯插值的短程（1~1.3s），不走步态、不取踏面 ——
       走路时脚要踩地，而上下车是"跨上去/跳下来"，本来就是一气呵成。 */
    if (a.trip){
      a.trip.t += dt;
      const u = Math.min(1, a.trip.t / a.trip.dur);
      const ee = ease01(u);
      const F = a.trip.from, T = a.trip.to;
      a.pos.x = F.x + (T.x - F.x) * ee;
      a.pos.z = F.z + (T.z - F.z) * ee;
      a.y = F.y + (T.y - F.y) * ee;
      a.yaw = F.yaw + angDiff(T.yaw, F.yaw) * ee;
      a.moved = 0; a.moveW = 0;
      if (u >= 1){
        const cb = a.trip.onDone;
        a.trip = null;
        if (cb) cb();
      }
    }
    /* 马夫握缰 / 系马抬手的权重（只驱动肘腕，见下面的姿态块） */
    a.coachW = approach(a.coachW, a.ride && a.def.id === VISIT.coachId ? 1 : 0, dt / 0.5);
    a.tieW = approach(a.tieW, a.tieTarget ? 1 : 0, dt / 0.6);
    /* 院子/台基面：马厩是 deferBootFirst 建的，人物 GLB 可能先到 ⇒ 头几次射线只打得到地形。
       所以头 4 秒（16 次 ×0.25s）**持续采样取最高**，之后冻结：院子面一建出来就被采用。
       只接受 [−0.4, 0.8] 的命中，免得把马厩屋顶（2.9m）当成地面。
       （第一版"打中即冻结"踩过：第一个采样点打到的正是地形 0.052 ⇒ 人整体矮 5cm。） */
    if (a.def.floorRay && !a.ride && !a.trip && (!a.floorDone || a.def.followFloor)){
      /* followFloor（走长路的人，2026-10-23 客人）：**边走边采样**，并把间隔从 0.25s 收到
         0.10s —— 0.25s 在 0.58m/s 下已经是 15cm 一格，起伏路面会看出"悬空/下陷"。
         站着不动（或已到站）时只在必要时补采一次，避免每帧打射线。 */
      if (!a.def.followFloor || a.moved > 1e-4
          || Math.hypot(a.pos.x - a._px, a.pos.z - a._pz) > 1e-4) a.sampleT -= dt;
      if (a.sampleT <= 0){
        a.sampleT = a.def.followFloor ? 0.10 : 0.25;
        const fy = a.def.followFloor
          ? sampleFloorNear(a.pos.x, a.pos.z, a.y, a.def.stepUp)
          : sampleFloor(a.pos.x, a.pos.z);
        const fyMax = a.def.floorMax !== undefined ? a.def.floorMax : 0.8;
        /* ⚠️ 下限不能再写死 −0.4（2026-10-23 踩到）：园子南门外那一段地面低到 −0.8，
           写死 −0.4 会把**合法路面**当成"屋顶"拒掉 ⇒ floorY 冻在上一格，
           人在下坡路上一路悬空（实测悬空 0.39m）。跟随型改用"相对当前高度"的窗口。 */
        const fyLo = a.def.followFloor ? a.y - 2.0 : -0.4;
        if (fy !== null && fy > fyLo && fy < fyMax){
          /* 老角色仍是"头 16 次取最高再冻结"：他们站在院子/台基上不动，
             取最高是为了等马厩台基建出来。跟随型直接取当前值。 */
          if (a.def.followFloor) a.floorY = fy;
          else if (a.floorY === null || fy > a.floorY + 0.004) a.floorY = fy;
        }
        if (!a.def.followFloor && ++a.floorTries >= 16) a.floorDone = true;
      }
    }
    /* 坐凳的人**坐的是凳子**，不是脚下那块地形：石桌四周是缓坡，跟着地形走会让
       同一条凳子上的两个人一个高一个低（go2 实测比 go1 低 8cm、沉到凳面以下）。
       fixedY = 钉在 spot.y（= 凳子所在的地面高，14-props 给的）。
       被马车载着 / 上下车过渡中：高度由 ride/trip 直接给，不取踏面（否则会被拉回地面）。 */
    const gy = (a.ride || a.trip) ? a.y
      : (a.seatY !== undefined ? a.seatY
      : (a.def.fixedY ? a.def.spot.y
      : (a.def.floorRay ? (a.floorY === null ? a.y : a.floorY) : groundHeight(a.pos.x, a.pos.z))));
    if (!a.ride && !a.trip){
      /* 位置：先落地点，再叠步态起伏。groundHeight 是缓坡，直接跟即可。
         跟随型（走长路的人）收敛快一点，起伏路面上不至于"慢半拍"地悬空。
         ⚠️ 18/s 在**台阶**上留了 8.6cm 的瞬时悬空（S3 实测：拱桥/廊道那段每级 0.2m 的
            台阶，走上去的那 0.2s 里脚底一直比踏面低）⇒ 跟随型改 34/s（时间常数 29ms）。
         ⚠️ 但**超过 15cm 的高差要直接落上去**：门内那道门槛比园内草地低 0.42m、
            门口的 24cm 下槛又比堂内地坪高 0.18m，用平滑跟就会看到人"从地里升上来"
            （实测瞬时差 0.088 / 0.078 且要 0.1s 才收完）。15cm 以下的起伏仍走平滑
            （缓坡、砖缝这类小起伏不该一格格跳）。普通角色仍 8/s。 */
      const gapY = gy - a.y;
      if (a.def.followFloor && Math.abs(gapY) > 0.15) a.y = gy;
      else a.y += gapY * Math.min(1, dt * (a.def.followFloor ? 34 : 8));
    }
    const o = a.def.idle;
    const p = a.step / (a.def.stepLen || STEP_LEN) * Math.PI;      // 步态相位（按走过的距离推进）
    const w = a.moveW;
    /* 影子跟着人走（2026-10-27）：阴影图是静态只渲一次的，人一动影子就留在原地，
       画面上就是"每走一步都有一块影子拖在脚后"（老黄："右脚始终感觉有个拖影"）。
       做法：**在动的时候不投影**（改用贴地软影），停下时再烘一次、落到他现在的站位。
       ⚠️ 切换才烘（整场景 shadow pass 很贵），不是每帧；坐车/上下车期间也不投影 ——
          否则会在车厢里烘出一个人的影子。 */
    const inMotion = w > 0.02 || !!a.ride || !!a.trip;
    const castNow = !inMotion;
    if (castNow !== a.shadowCast){
      a.shadowCast = castNow;
      for (const m of a.meshes) m.castShadow = castNow;
      markCasterBoxDirty();
      renderer.shadowMap.needsUpdate = true;
    }
    if (a.blob) a.blob.visible = w > 0.02 && !a.ride && !a.trip;
    const sw = Math.sin(p);
    /* 起伏：两腿并拢（sin p = 0）髋最高、张开（|sin p| = 1）最低，降幅按腿长几何 ⇒ 支撑脚贴地。 */
    const sp2 = sw * sw;
    const bob = -(a.legDrop || 0) * sp2 * w;

    /* ── 孩子跳（可选）：站着的角色每隔 hopEvery 秒蹦一下 ───────────────────
       只做 **腿部 + 整身抛物线**：肩部不动（腰/衣摆被手骨误权重，抬臂会撕）。
       起跳相位用 hopT 归一化：0~0.32 下蹲蓄力、0.32~0.78 腾空、0.78~1 落地缓冲。 */
    let hopY = 0, hopCrouch = 0, hopTuck = 0;
    const he = o.hopEvery;
    if (he && w < 0.2 && !a.riteBusy){        // 礼仪段当差时不蹦（作揖/端盏中途蹦一下不成体统）
      a.hopWait -= dt;
      if (a.hopWait <= 0 && a.hopT <= 0){
        a.hopT = 1e-4;
        a.hopDur = he[2] || 0.62;
        a.hopWait = he[0] + (he[1] - he[0]) * det(a.hopN++ + a.phase * 13.7);
      }
      if (a.hopT > 0){
        a.hopT += dt;
        const u = Math.min(1, a.hopT / a.hopDur);
        if (u < 0.32){
          const q1 = u / 0.32;
          hopCrouch = 0.30 * Math.sin(q1 * Math.PI * 0.5);      // 下蹲
        } else if (u < 0.78){
          const q1 = (u - 0.32) / 0.46;
          hopY = (o.hopH || 0.20) * Math.sin(q1 * Math.PI);      // 腾空抛物线
          hopTuck = 0.55 * Math.sin(q1 * Math.PI);               // 收起小腿
          hopCrouch = -0.10 * Math.sin(q1 * Math.PI);            // 起跳伸直
        } else {
          const q1 = (u - 0.78) / 0.22;
          hopCrouch = 0.22 * Math.sin(q1 * Math.PI);             // 落地缓冲
        }
        if (u >= 1) a.hopT = 0;
      }
    }
    a.holder.position.set(a.pos.x, a.y + bob + hopY - hopCrouch * 0.07, a.pos.z);
    a.holder.rotation.y = a.yaw;
    if (a.ride && a.ride.tilt !== undefined) a.holder.rotation.z = a.ride.tilt;   // 秋千：随坐板绕 z 摆（order ZYX，见 tickSwingDirector）

    /* 跪坐权重 0→1 平滑过渡（换姿势不能"啪"一下跪下） */
    if (a.kneelTarget > a.kneelW) a.kneelW = Math.min(a.kneelTarget, a.kneelW + dt * 2.2);
    else if (a.kneelTarget < a.kneelW) a.kneelW = Math.max(a.kneelTarget, a.kneelW - dt * 2.2);
    const k = a.kneelW;
    if (a.sitTarget > a.sitW) a.sitW = Math.min(a.sitTarget, a.sitW + dt * 2.2);
    else if (a.sitTarget < a.sitW) a.sitW = Math.max(a.sitTarget, a.sitW - dt * 2.2);
    const st2 = a.sitW;

    const b = Math.sin(_t * 1.05 + a.phase);
    const h = Math.sin(_t * 0.31 + a.phase * 1.7);
    setSetA(a);                   // 原 `_setA = a;`（2026-12-17 搬到 16c；必须在下面第一处 setS 之前）
    /* 骨骼写入走 setS + 标量槽 _SB（2026-11-26，见 setS 注释；原 `const set = setBone` 别名已撤）。 */

    /* ── 步态（w→0 时全部回零，站姿与 P1 逐字一致）────────────────────────
       屈膝相位：腿往前送的半程（cos>0）才弯；支撑期直着撑住重量。
       踝：跟落抬趾、趾离压趾，用 ±GAIT.foot 的小幅反向补偿。 */
    /* 坐凳：大腿抬平（1.44rad）、小腿往下折、脚掌踏平。
       ⚠️⚠️ 这套骨架的**左右大腿局部 X 轴并没有镜像** —— actor-leg-axis.mjs 实测：
          两条腿都给 +0.3 时膝都往后 0.14m、给 −0.3 时都往前 0.10m。所以：
            · **步态**必须异号才能交替（Left +amp·sw / Right −amp·sw）；
            · **对称动作**（蹲 / 跪 / 坐）必须同号。写异号会让一条腿往前、另一条
              甩到身后：坐凳第一版右膝跑到身后 0.42m、右踝比髋还高 0.28m，
              裙下露出一大块深色裤腿，读作"背后挂着一块黑布"（v-east 出图）。 */
    /* 蹲（hopCrouch）：大腿往前（负）+ 屈膝（正）。2026-12-10 前两项符号都反（大腿往后 + 反关节），
       蹲下去是"膝盖往后折"。现在与坐/跪同口径；整身下沉随之改为 0.07·crouch（几何反算）。 */
    const cs = curSit(a); const legSym = -hopCrouch * 0.8 - GAIT.lead * w - KNEEL.thigh * k - cs.thigh * st2;   // 两条腿共用的对称分量
    (_SB[0] = a.amp * sw * w + legSym, _SB[1] = 0, _SB[2] = 0, setS('LeftUpperLeg'));    // 步态异号（交替）
    (_SB[0] = -a.amp * sw * w + legSym, _SB[1] = 0, _SB[2] = 0, setS('RightUpperLeg'));   // 对称分量同号（同向前屈）
    /* 摆动期屈膝：L 腿大腿往前送是 cos p < 0（见 STEP_LEN 注释 ②），R 腿相反。 */
    const kneeL = GAIT.knee * Math.pow(Math.max(0, -Math.cos(p)), 1.2) * w;
    const kneeR = GAIT.knee * Math.pow(Math.max(0,  Math.cos(p)), 1.2) * w;
    (_SB[0] = kneeL + Math.max(0, hopCrouch) * 1.8 + hopTuck + KNEEL.knee * k + cs.knee * st2, _SB[1] = 0, _SB[2] = 0, setS('LeftLowerLeg'));
    (_SB[0] = kneeR + Math.max(0, hopCrouch) * 1.8 + hopTuck + KNEEL.knee * k + cs.knee * st2, _SB[1] = 0, _SB[2] = 0, setS('RightLowerLeg'));
    (_SB[0] = -GAIT.foot * sw * w - 0.5 * kneeL + KNEEL.foot * k + cs.foot * st2, _SB[1] = 0, _SB[2] = 0, setS('LeftFoot'));
    (_SB[0] = GAIT.foot * sw * w - 0.5 * kneeR + KNEEL.foot * k + cs.foot * st2, _SB[1] = 0, _SB[2] = 0, setS('RightFoot'));
    (_SB[0] = 0.010 * w, _SB[1] = GAIT.hipYaw * sw * w, _SB[2] = GAIT.hipRoll * Math.cos(p) * w, setS('Hips'));

    /* A 姿势 → 自然垂手（实测左 +Y / 右 -Y）。只对文士生效，仕女本来就是垂手。 */
    const ad = o.armDown || 0;
    /* 逐角色垂手系数：不同资产的绑定姿势不一样（客人本来就近垂手，用主人的角会抱手） */
    const ADK = a.def.armDownK || ARM_DOWN;
    /* 自然垂手的基准角（客人/文士；其余角色为 null ⇒ 走旧的"只绕 X"口径）。
       ⚠️ 必须定义在 `if (ad > 0.001)` **外面**：下面的捧卷/端茶/作揖都要从这个基准过渡，
          写在块里就会变成"块内可见"，那三段拿不到、手会在切换时弹回旧姿势。 */
    const relaxed = RELAXED_ARM[a.def.id] || null;
    setArmCtx(relaxed, ADK, ad);      // 原 _armRelaxed = relaxed; _armADK = ADK; _armAd = ad;（2026-12-17 搬到 16c）
    const armBaseX = armBaseXOf, armBaseZ = armBaseZOf, handBase = handBaseOf;   // 原为每帧闭包
    if (ad > 0.001){
      /* 绕 X；⚠️ **两只手都是负号**，不是镜像反号 —— 这一条实测过两遍：
         第一次按"镜像"给右臂写 +ad，结果右胳膊被抬到脸旁（左臂正常）；
         actor-right-arm-sign.mjs 按产品 set() 口径单扫右臂：x=−1.2 ⇒ 手 (−0.295,0.994,0.214)、
         x=+1.2 ⇒ (−0.369,1.475,−0.343)（抬起来了）。所以左右同为 −。 */
      /* 走路时手臂前后摆（2026-10-25 老黄："走路时手的位置和姿态像 gay"）：
         · 原来走路时两条胳膊**完全不动**、直挺挺垂着，这是被读成"扭捏"的主因；
         · 摆动的轴是 **X**（actor-swing-axis.mjs 实测：x 每 0.2rad 手前后走 5~6cm、
           上下只 2cm；绕 z 则是 3cm 前后 + 5cm 上下 = 张翅膀，第一版就栽在这）；
         · 左右**反号**：左 x 更负 = 手往前、右 x 更正 = 手往后 ⇒ 与腿交替；
         · 幅度 0.40rad，配 0.10~0.26rad 屈肘（摆到前面那只手更弯）+ 前臂内旋 ±0.12
           让掌心朝向身体 —— 直臂摆动像机器人，掌心朝外像"端着架子"。 */
      if (relaxed){
        /* 自然垂手（站与走共用同一组基准角）：手在大腿旁、掌心朝内；走路只叠前后摆。
           基准角由 arm-2axis / hand-sweep 两个探针实测解出（见 RELAXED_ARM 注释）。
           ⚠️ 2026-11-09 坐姿补偿（见 SIT_ARM 注释）：坐下时髋降了 0.36m 而手还按
              站着的高度垂着 ⇒ 整只手插进坐面板（实测主人 46 个手/指顶点、18 个前臂）。
              按 st2 把肘收起来、手放大腿上；stand→sit 是一维加权，不会跳。 */
        const sl = st2;
        const swing = Math.sin(p) * 0.16 * w;
        (_SB[0] = relaxed.x - swing + SIT_ARM.x * sl, _SB[1] = 0, _SB[2] = relaxed.z + SIT_ARM.z * sl, setS('LeftUpperArm'));
        /* ⚠️ 右臂的 x 是**反号**的（见上面"左右反号"那条实测：左 x 更负 = 手往前、
              右 x 更正 = 手往后）。
           ⚠️⚠️ 2026-11-09 这里两侧都取 +x 是**试出来的**，不是推出来的：按 −x 给右边
              虽然把手从背后救回来了，却把手臂甩进扶手（armL 上 90 个刚性件，
              rx −0.41~−0.35 正好是扶手内沿）。原因是这条臂的骨骼轴在左右两侧
              不是纯反号关系（RELAXED_ARM 的 z 是反号的、x 的正负与摆动同向）。
              最终两个符号组合的实测（out/_diag/seat-clip2-20261109）：
                +x / +x → 268、+x / −x → 268、−x / +x（本条）→ 最低。
              再动这两个符号之前，先把这三种组合重跑一遍，别凭"应该反号"直接改。 */
        (_SB[0] = relaxed.x + swing + SIT_ARM.x * sl, _SB[1] = 0, _SB[2] = -relaxed.z - SIT_ARM.z * sl, setS('RightUpperArm'));
        (_SB[0] = relaxed.ex + 0.05 * Math.max(0,  Math.sin(p)) * w + SIT_ARM.ex * sl, _SB[1] = 0, _SB[2] = 0, setS('LeftLowerArm'));
        (_SB[0] = relaxed.ex + 0.05 * Math.max(0, -Math.sin(p)) * w + SIT_ARM.ex * sl, _SB[1] = 0, _SB[2] = 0, setS('RightLowerArm'));
        (_SB[0] = relaxed.hx + SIT_ARM.hx * sl, _SB[1] = relaxed.hy, _SB[2] = relaxed.hz, setS('LeftHand'));
        (_SB[0] = relaxed.hx + SIT_ARM.hx * sl, _SB[1] = -relaxed.hy, _SB[2] = -relaxed.hz, setS('RightHand'));
        for (const sd of SIDES){
          (_SB[0] = 0.45, _SB[1] = 0, _SB[2] = 0, setS(_BN[sd].IndexProximal));
          (_SB[0] = 0.45, _SB[1] = 0, _SB[2] = 0, setS(_BN[sd].MiddleProximal));
          (_SB[0] = 0.32, _SB[1] = 0, _SB[2] = 0, setS(_BN[sd].IndexIntermediate));
          (_SB[0] = 0.32, _SB[1] = 0, _SB[2] = 0, setS(_BN[sd].MiddleIntermediate));
          (_SB[0] = -0.32, _SB[1] = 0, _SB[2] = 0, setS(_BN[sd].ThumbProximal));
          (_SB[0] = -0.26, _SB[1] = 0, _SB[2] = 0, setS(_BN[sd].ThumbIntermediate));
          (_SB[0] = -0.14, _SB[1] = 0, _SB[2] = 0, setS(_BN[sd].ThumbDistal));
        }
      } else {
        const swing = Math.sin(p) * 0.40 * w;
        (_SB[0] = -ADK * ad - swing, _SB[1] = 0, _SB[2] = 0, setS('LeftUpperArm'));
        (_SB[0] = -ADK * ad + swing, _SB[1] = 0, _SB[2] = 0, setS('RightUpperArm'));
        if (w > 0.02){
          const bendL = 0.10 + 0.16 * Math.max(0, Math.sin(p)) * w;
          const bendR = 0.10 + 0.16 * Math.max(0, -Math.sin(p)) * w;
          (_SB[0] = bendL, _SB[1] = 0.12, _SB[2] = 0, setS('LeftLowerArm'));
          (_SB[0] = bendR, _SB[1] = -0.12, _SB[2] = 0, setS('RightLowerArm'));
        }
      }
    }
    /* ── 捧卷读（P2 最后一件）：两手抬到胸前、捧着卷轴读 ────────────────────
       相位：0 捧读(a.scrollHold 秒) → 1 放下(1s) → 2 喝茶(4.2s，复用 TEA_ARM)
             → 3 举起(1s) → 0
       权重 a.scrollW 在 0/2 相是纯粹的 1/0、中间两相各 1s 缓动 ⇒ 手不会瞬移，
       且放下之后茶盏才端起来（两种手位共用右臂，必须互斥）。
       与 armDown 的基线做加权过渡：w=0 时逐字等于"自然垂手"。 */
    /* 到访期间（从客人走到门口起）：文士退出"捧卷 ↔ 端茶"的日常循环。
       否则他会在迎客路上一手卷轴一手茶盏（规划文档 §3 第 6 条点名的风险）。 */
    const visiting = a.def.id === VISIT.hostId && VISIT.phase !== 'idle';
    /* ⚠️ 2026-10-27 真 bug（老黄："走路姿势，手还是不对"）：捧卷只在**站定**时做。
       之前只判 !visiting ⇒ 文士在自己散步时**边走边捧卷**，走路臂姿被 SCROLL 的手位整个覆盖，
       画面上就是"两只手摊在身前、掌心朝下"（卷轴又被宽袖挡住看不见）。
       w>0.05 时走进下面的 else-if，卷轴 0.55s 收起、手臂回到步行摆臂。 */
    if (o.scroll && !visiting && w < 0.05){
      a.scrollT += dt;
      if (a.scrollPhase === 0 && a.scrollT >= a.scrollHold){
        a.scrollPhase = 1; a.scrollT = 0;
      } else if (a.scrollPhase === 1 && a.scrollT >= SCROLL.trans){
        a.scrollPhase = 2; a.scrollT = 0;
        a.teaT = 1e-4;                                   // 卷轴放下了，端盏
        a.teaWait = o.teaEvery[0] + (o.teaEvery[1] - o.teaEvery[0]) * det(a.teaN++ + a.phase * 5.1);
      } else if (a.scrollPhase === 2 && a.teaT <= 0 && a.scrollT > 0.1){
        a.scrollPhase = 3; a.scrollT = 0;                // 喝完，把卷轴捧回去
      } else if (a.scrollPhase === 3 && a.scrollT >= SCROLL.trans){
        a.scrollPhase = 0; a.scrollT = 0;
        a.scrollHold = SCROLL.hold[0] + (SCROLL.hold[1] - SCROLL.hold[0]) * det(a.scrollN++ + a.phase * 7.7);
      }
      const u2 = a.scrollT / SCROLL.trans;
      a.scrollW = a.scrollPhase === 0 ? 1
                : a.scrollPhase === 1 ? 1 - ease01(u2)
                : a.scrollPhase === 2 ? 0 : ease01(u2);
      if (a.scrollW > 0.001){
        const w2 = a.scrollW, L = SCROLL.L, Rr = SCROLL.R;
        /* 从"自然垂手"的基准过渡（含手腕角）—— 只过渡上臂会让手在收起/捧起时闪一下。 */
        const hbL = handBase('Left'), hbR = handBase('Right');
        const exB = relaxed ? relaxed.ex : 0;
        (_SB[0] = armBaseX() * (1 - w2) + L.sx * w2, _SB[1] = L.sy * w2, _SB[2] = armBaseZ('Left') * (1 - w2) + L.sz * w2, setS('LeftUpperArm'));
        (_SB[0] = armBaseX() * (1 - w2) + Rr.sx * w2, _SB[1] = Rr.sy * w2, _SB[2] = armBaseZ('Right') * (1 - w2) + Rr.sz * w2, setS('RightUpperArm'));
        (_SB[0] = L.ex * w2 + exB * (1 - w2), _SB[1] = 0, _SB[2] = 0, setS('LeftLowerArm'));
        (_SB[0] = Rr.ex * w2 + exB * (1 - w2), _SB[1] = 0, _SB[2] = 0, setS('RightLowerArm'));
        (_SB[0] = SCROLL.hx * w2 + hbL[0] * (1 - w2), _SB[1] = hbL[1] * (1 - w2), _SB[2] = hbL[2] * (1 - w2), setS('LeftHand'));
        (_SB[0] = SCROLL.hx * w2 + hbR[0] * (1 - w2), _SB[1] = hbR[1] * (1 - w2), _SB[2] = hbR[2] * (1 - w2), setS('RightHand'));
        /* 握木轴：食指/中指扣住、拇指内收（比端盏更实 —— 卷轴是有重量的） */
        for (const sd of SIDES){
          (_SB[0] = 0.85 * w2, _SB[1] = 0, _SB[2] = 0, setS(_BN[sd].IndexProximal));
          (_SB[0] = 0.85 * w2, _SB[1] = 0, _SB[2] = 0, setS(_BN[sd].MiddleProximal));
          (_SB[0] = 0.62 * w2, _SB[1] = 0, _SB[2] = 0, setS(_BN[sd].IndexIntermediate));
          (_SB[0] = 0.62 * w2, _SB[1] = 0, _SB[2] = 0, setS(_BN[sd].MiddleIntermediate));
          (_SB[0] = -0.55 * w2, _SB[1] = 0, _SB[2] = 0, setS(_BN[sd].ThumbProximal));
          (_SB[0] = -0.48 * w2, _SB[1] = 0, _SB[2] = 0, setS(_BN[sd].ThumbIntermediate));
          (_SB[0] = -0.30 * w2, _SB[1] = 0, _SB[2] = 0, setS(_BN[sd].ThumbDistal));
        }
      }
    } else if (o.scroll){
      /* 迎客期间：卷轴**在 0.55s 内收掉**，不是"啪"一下消失 —— 这一步就发生在客人面前，
         直接归零会让手里的卷轴凭空不见。收完再回到"垂手"基线。 */
      a.scrollW = Math.max(0, a.scrollW - dt / 0.55);
      if (a.scrollW <= 1e-3){ a.scrollPhase = 0; a.scrollT = 0; }
    }
    /* 手持草料：只动**左肘**（肩保持垂手），手指松松地扣着草把 —— 见 HAY_ARM。
       马车版到访时马夫在驾车/系马，草把收起（否则一手草一手缰）。
       2026-10-28 杂役状态机：a.hayHeld（抓到草 → 喂完）才持把，去草料堆的路上空手。 */
    if (o.hay && a.hayHeld && a.coachW < 0.05 && a.tieW < 0.05){
      /* 递草的慢摆（2026-10-27 老黄："没有任何动作"）：前臂 ±0.10rad、约 5.7s 一个来回，
         草把跟着手腕上下 ~7cm —— 远看是"把草往马嘴前送一送"，不是端着一动不动。 */
      (_SB[0] = HAY_ARM.ex + 0.10 * Math.sin(_t * 1.1 + a.phase), _SB[1] = 0, _SB[2] = 0, setS('LeftLowerArm'));
      (_SB[0] = 0.70, _SB[1] = 0, _SB[2] = 0, setS('LeftIndexProximal'));
      (_SB[0] = 0.70, _SB[1] = 0, _SB[2] = 0, setS('LeftMiddleProximal'));
      (_SB[0] = 0.50, _SB[1] = 0, _SB[2] = 0, setS('LeftIndexIntermediate'));
      (_SB[0] = 0.50, _SB[1] = 0, _SB[2] = 0, setS('LeftMiddleIntermediate'));
      (_SB[0] = -0.45, _SB[1] = 0, _SB[2] = 0, setS('LeftThumbProximal'));
      (_SB[0] = -0.38, _SB[1] = 0, _SB[2] = 0, setS('LeftThumbIntermediate'));
      (_SB[0] = -0.24, _SB[1] = 0, _SB[2] = 0, setS('LeftThumbDistal'));
    }
    /* ── 车夫握缰 / 系马（2026-10-23）─────────────────────────────────────────
       这只 rig 的**肩不能转**（腰带有一批顶点贴着前臂骨，见 BRUSH 的注释），所以
       驾车与系马都只动**肘 + 腕 + 指**：两条前臂抬到略高于水平、手扣住缰绳。
       视觉距离 15~25m ⇒ 读的是"两条胳膊往前伸、在胸前抓着东西"，够。
       ⚠️ 权重取 max(coachW, tieW)：两种状态互斥，但过渡帧会有短暂重叠。 */
    const rein = Math.max(a.coachW || 0, a.tieW || 0);
    if (rein > 0.001){
      const cw = rein;
      /* ⚠️ 2026-11-02 老黄："马夫上车后怎么又变成蓝色恶魔了"。
         实测（outputs/_diag/coach-ab-20261102：把骨逐个归位做 A/B）：
         抬前臂到 −1.10/−1.22 rad 时，**整片袖口（贴图是米白内衬）被前臂骨带到
         腿上摊成一团**，深蓝上身 + 米白一大团 ⇒ 远看就是"蓝色怪物"。
         手臂归位到垂下后完全消失 ⇒ 真因是"抬得太高 + 这个模型的袖子绑得很低"。
         这段只有 15~25m 的观看距离，"两条胳膊往前伸、抓着东西"就够了，
         不需要把前臂抬到胸前 —— 收小 0.35~0.4 rad，手落在膝前。 */
      if (!a.riteBucket) (_SB[0] = -0.85 * cw, _SB[1] = 0, _SB[2] = 0, setS('LeftLowerArm'));   // 礼仪·接马：左手拎着水桶，只用右手牵缰
      (_SB[0] = -0.72 * cw, _SB[1] = 0, _SB[2] = 0, setS('RightLowerArm'));
      (_SB[0] = 0.34 * cw, _SB[1] = 0, _SB[2] = 0, setS('LeftHand'));
      (_SB[0] = 0.34 * cw, _SB[1] = 0, _SB[2] = 0, setS('RightHand'));
      for (const sd of SIDES){
        (_SB[0] = 0.95 * cw, _SB[1] = 0, _SB[2] = 0, setS(_BN[sd].IndexProximal));
        (_SB[0] = 0.95 * cw, _SB[1] = 0, _SB[2] = 0, setS(_BN[sd].MiddleProximal));
        (_SB[0] = 0.70 * cw, _SB[1] = 0, _SB[2] = 0, setS(_BN[sd].IndexIntermediate));
        (_SB[0] = 0.70 * cw, _SB[1] = 0, _SB[2] = 0, setS(_BN[sd].MiddleIntermediate));
        (_SB[0] = -0.60 * cw, _SB[1] = 0, _SB[2] = 0, setS(_BN[sd].ThumbProximal));
        (_SB[0] = -0.52 * cw, _SB[1] = 0, _SB[2] = 0, setS(_BN[sd].ThumbIntermediate));
        (_SB[0] = -0.34 * cw, _SB[1] = 0, _SB[2] = 0, setS(_BN[sd].ThumbDistal));
      }
    }

    /* ── 品茶（P2「喝茶」）：端着 → 抬到唇边 → 放下 ────────────────────────────
       4.2s 一个来回（抬 1.3 / 停 1.6 / 落 1.3），间歇 8~14s。
       只在**喝茶那只手**上写（右手），左臂继续走 armDown —— 两只手都端起来就成了"捧"。
       ⚠️ 与"捧卷轴"互斥：文士双手都占着卷轴时不能端盏 ⇒ 只在卷轴放下的那一相
          （a.scrollPhase === 2）才跑这段；其余时候把 sip 归零（否则低头角会冻住）。 */
    /* 同理：走路时不端盏（否则右臂被 TEA_ARM 抬到胸前，摆臂消失）。 */
    if (o.tea && (!visiting || (a.offerW || 0) > 0.001) && w < 0.05){
      let sip = 0;
      if (visiting){
        /* 迎客到访（S4）：举盏的权重由导演层给（1.2s 举到位、停 4.5s、1s 放下），
           不走"自己口渴喝一口"那套循环 —— 客人还坐着，主人不该自己灌茶。 */
        sip = a.offerW || 0;
        a.sipW = sip;
        a.teaT = 0;
      } else {
      a.teaWait -= dt;
      if (a.teaWait <= 0 && a.teaT <= 0){
        a.teaT = 1e-4;
        a.teaWait = o.teaEvery[0] + (o.teaEvery[1] - o.teaEvery[0]) * det(a.teaN++ + a.phase * 5.1);
      }
      if (a.teaT > 0){
        a.teaT += dt;
        const u = Math.min(1, a.teaT / 4.2);
        sip = u < 0.31 ? ease01(u / 0.31) : (u < 0.69 ? 1 : 1 - ease01((u - 0.69) / 0.31));
        if (u >= 1) a.teaT = 0;
      }
      a.sipW = sip;
      }
      const A = TEA_ARM.hold, B = TEA_ARM.lift;
      /* 抬手权重：sip 0→0.35 是从"垂手"抬到胸前（hold），0.35→1 才是举到颌下（lift）。
         ⚠️ 2026-10-25：原来 sip=0 就直接写 hold ⇒ 他**一整天端着一只看不见的盏**，
         出图里读成"伸手/让路"（杯子 3.9cm，被袖口挡住）。现在手垂着，喝茶才抬。 */
      const r1 = Math.min(1, sip / 0.35);
      const r2 = Math.max(0, Math.min(1, (sip - 0.35) / 0.65));
      /* ⚠️⚠️ 2026-11-12 老黄真机截图："喝茶时坐姿穿模"（手臂插进身体/椅子）。
         根因：TEA_ARM 的 hold/lift 两组角是**站姿**解出来的（见 16a-actor-props 里
         那段求解注释），而 sf 是"坐着喝茶"——人已经坐下（髋降 0.36m），这两组绝对角
         把手臂抬到**站立时**的胸前高度，等于相对坐姿多抬了 0.36m ⇒ 插进身体。
         通用坐姿补偿 SIT_ARM（见上方注释）只叠在 relaxed 分支上，而本段在其后
         **绝对覆盖**右臂 ⇒ 补偿被整个冲掉。所以这里必须自己把 sl 带上。
         做法：与 SIT_ARM 同一套加权口径（x 前摆 / z 外展 / ex 屈肘），按 sl 乘进去。
         ⚠️ 只在"正在喝茶（r1>0）"时叠 —— r1=0 时 keep 的就是 relaxed 分支已经算好的
            坐姿手位，不能再加一遍（会叠加成两倍）。 */
      const bl = armBaseX() + SIT_ARM.x * st2;
      const bz = armBaseZ('Right') - SIT_ARM.z * st2;
      const hbR = handBase('Right');
      const exB = (relaxed ? relaxed.ex : 0) + SIT_ARM.ex * st2;
      /* 2026-12-02：坐姿休息起手从 SIT_ARM 出发（r1=0 时对齐双膝手位），避免 r1∈(0,1) 先回落穿座板；
         端起到位后（r1=1）走 TEA_SIT_ARM，站姿（st2=0）逐位等价。 */
      (_SB[0] = bl * (1 - r1) + (A.sx + (B.sx - A.sx) * r2 + TEA_SIT_ARM.x * st2) * r1, _SB[1] = 0, _SB[2] = bz * (1 - r1) + (A.sz + (B.sz - A.sz) * r2 - TEA_SIT_ARM.z * st2) * r1, setS('RightUpperArm'));
      (_SB[0] = exB * (1 - r1) + (A.ex + (B.ex - A.ex) * r2 + TEA_SIT_ARM.ex * st2) * r1, _SB[1] = 0, _SB[2] = 0, setS('RightLowerArm'));
      (_SB[0] = (hbR[0] + SIT_ARM.hx * st2) * (1 - r1) + (A.hx + (B.hx - A.hx) * r2 + TEA_SIT_ARM.hx * st2) * r1, _SB[1] = hbR[1] * (1 - r1), _SB[2] = hbR[2] * (1 - r1), setS('RightHand'));
      /* 指节：虚握盏身（食指/中指弯、拇指内收扣住盏沿） */
      const cu = 0.80 + 0.10 * sip;
      (_SB[0] = cu, _SB[1] = 0, _SB[2] = 0, setS('RightIndexProximal'));
      (_SB[0] = cu, _SB[1] = 0, _SB[2] = 0, setS('RightMiddleProximal'));
      (_SB[0] = 0.55, _SB[1] = 0, _SB[2] = 0, setS('RightIndexIntermediate'));
      (_SB[0] = 0.55, _SB[1] = 0, _SB[2] = 0, setS('RightMiddleIntermediate'));
      (_SB[0] = -0.55, _SB[1] = 0, _SB[2] = 0, setS('RightThumbProximal'));
      (_SB[0] = -0.50, _SB[1] = 0, _SB[2] = 0, setS('RightThumbIntermediate'));
      (_SB[0] = -0.33, _SB[1] = 0, _SB[2] = 0, setS('RightThumbDistal'));
    } else if (o.tea){
      a.sipW = 0; a.teaT = 0;      // 双手占着卷轴：不端盏、也不留上一杯的低头角
    }
    /* ── 马夫杂役状态机（2026-10-28）：拿草喂马的行程，与上面的刷马循环互补 ──────
       ⚠️ 配置在 **def.chores**（不是 o=idle——这层的 o 是 def.idle，第一版写成
          o.chores 恒 undefined，状态机静默不跑：与 GO_ARM 键名拼错同族的坑）。
       行走用 giveRoute（mode once），到站看 a.arrived —— 与迎客导演层同一套机制，
       探针快进走同一条路径。 */
    if (a.def.chores && !a.riteBusy){          // 礼仪·接马期间杂役暂停（由 tickRiteGroom 驱动）
      const C = a.def.chores;
      const G3 = groomGoals(C);              // 实时站位（null = 马还没装好 ⇒ 原地待着）
      const H3 = G3 ? G3.H : null;
      a.choreT -= dt;
      a.grabW = approach(a.grabW, a.chore === 'grab' ? 1 : 0, dt / 0.45);
      /* 人在马边上（≤1.95m）且不是在跑腿 ⇒ 把马按住（刷毛/喂草时马站着不动） */
      if (H3){
        const P3 = horsePose(H3);
        const near = Math.hypot(a.pos.x - P3.x, a.pos.z - P3.z) < 1.95 &&
                     a.chore !== 'toHay' && a.chore !== 'grab';
        if (near !== GROOM_H.held){ GROOM_H.held = near; holdHorse(H3, near); }
      }
      _grA = a; _grDt = dt; _grH = H3;                 // 原为三条每帧闭包（见 groomDistTo 注释）
      const distTo = groomDistTo, faceTo = groomFaceTo, goTo = groomGoTo;
      /* 走向一个"会动的目标"：目标漂开 >0.12m 才重新给一次路线（每帧重给会把路径
         反复从当前位置重建、把绕行点抖掉）。
         ⚠️ 2026-10-29 两个真 bug 都在这段：
         ① "走满 8s 就认了"是固定值 —— 从草料堆走回来 8m、0.55m/s 要 15s，
            于是走到半路就判"到了"，人一边"喂草"一边还在往前走；
         ② **只在目标点变化时才重算路线** —— 而辕马是"车开进来之后才停到院场里"的，
            算路线那一刻它们还在路上（实测 z≈10），等他走回来时马已经停在 z≈2.2，
            旧路线正好从马身中间穿过去。现在走动期间每 1.2s 按当前马位重算一次。 */
      if (a.chore === 'idle'){
        faceTo(G3 ? G3.muzzle : null);
        if (G3 && distTo(G3.idle) > 0.55 && a.brushW < 0.05 && a.moveW < 0.1) goTo(G3.idle, C.speed, 0.45);
        /* 开程要等刷马收工（brushT 归零、权重落定），否则他一边刷马一边迈步 */
        if (a.choreT <= 0 && a.brushT <= 0 && a.brushW < 0.05){
          a.chore = 'toHay';
          a.hayHeld = false;                       // 空手去拿草
          a._goalKey = null;
          /* 去草料堆也要绕开停在院里的马（原来是一条直给路线，正好从两匹辕马中间穿过去） */
          routeToHorse(a, C.hayPt, null, C.speed);
        }
      } else if (a.chore === 'toHay'){
        /* 车可能在半路开进来停住 ⇒ 走动期间也要按当前马位重算（同 goTo 的道理） */
        a._replanT = (a._replanT || 0) + dt;
        if (a._replanT > 1.2 && !a.arrived &&
            Math.hypot(C.hayPt[0] - a.pos.x, C.hayPt[1] - a.pos.z) > 0.6){
          a._replanT = 0;
          routeToHorse(a, C.hayPt, null, C.speed);
        }
        if (a.arrived){ a.chore = 'grab'; a.grabT = C.grabDur; }
      } else if (a.chore === 'grab'){
        a.grabT -= dt;                             // ⚠️ 抓草有自己的计时（choreT 是 idle/feed 的）
        turnToward(a, C.hayYaw, dt);               // 面向草堆再抓
        /* 左臂往堆里够 + 小幅扒拉（同喂草的慢摆口径），前俯由 grabW 抬升 lean */
        (_SB[0] = -0.62, _SB[1] = 0, _SB[2] = 0.18, setS('LeftUpperArm'));
        (_SB[0] = 0.40 + 0.10 * Math.sin(_t * 2.2), _SB[1] = 0, _SB[2] = 0, setS('LeftLowerArm'));
        if (a.grabT <= 0){                         // 抓完：草把入手，走回马嘴边
          a.chore = 'back';
          a.hayHeld = true;
          a._goalKey = null;
          if (!G3){ a.chore = 'idle'; a.hayHeld = false; }
        }
      } else if (a.chore === 'back'){
        /* 马可能在他去拿草这段时间里走了 —— 每帧对一次新站位，别按旧点硬走 */
        if (!G3){ a.chore = 'idle'; a.hayHeld = false; a.choreT = 2; }
        else if (goTo(G3.feed, C.speed, 0.30)){
          a.chore = 'feed';
          a.choreT = C.feed[0] + (C.feed[1] - C.feed[0]) * det(a.placeN++ + a.phase * 3.7);
        }
      } else if (a.chore === 'feed'){
        faceTo(G3 ? G3.muzzle : null);             // 面向**此刻**的马嘴递草
        if (a.choreT <= 0){                        // 喂完：收工回去站着等下一轮
          a.chore = 'idle';
          a.hayHeld = false;
          a._goalKey = null;
          a.choreT = C.wait[0] + (C.wait[1] - C.wait[0]) * det(a.stopN++ + a.phase * 5.9);
        }
      } else if (a.chore === 'toBrush'){
        if (!G3){ a.chore = 'idle'; }
        else if (goTo(G3.brush, C.speed, 0.26)){ a.chore = 'brush'; a.brushT = 1e-4; }
      } else if (a.chore === 'brush'){
        if (G3) turnToward(a, Math.atan2(horsePose(H3).x - a.pos.x, horsePose(H3).z - a.pos.z), dt);
        if (a.brushT <= 0){                        // 一轮刷完，退回看马的站位，不在马身边干站着
          a.chore = 'brushBack';
          a._goalKey = null;
        }
      } else if (a.chore === 'brushBack'){
        if (!G3 || goTo(G3.idle, C.speed, 0.30)){
          a.chore = 'idle';
          /* 刷完立刻轮到喂草。两侧各自计时会让"间歇较短的那一项"反复抢先
             （实测喂草整整 200 秒轮不到）⇒ 这里显式把下一个杂役让给喂草；
             喂完时 brushWait 早已减到负值，下一轮自然接刷马，形成交替。 */
          a.choreT = 0;
        }
      }
    }
    /* ── 刷马（P3）：站起来、抬前臂、来回刷 —— **只动肘/腕** ──────────────────
       · 只在站着（w<0.3）时开始，走路自然打断；
       · 一轮 9.2s：0.9s 抬 / 7.4s 刷 / 0.9s 收，间歇 7~12s（其间继续前俯看马吃草）；
       · 摆动**叠加在肘上**（腕反相做"手腕带一下"），上臂一动不动 ⇒ 腰带安全
         （实测：右肘/右腕骨上挂的顶点离骨轴 ≤0.132m、无一个 >0.14m 的越界顶点）；
       · 刷子每帧按"腕 + 前臂方向 10cm"重摆，朝向 = 前臂方向（刷面正对马身）。 */
    if (o.brush){
      const ev = o.brushEvery || BRUSH.every;
      _nwA = a; _nwEv = ev;
      const nextWait = brushNextWait;               // 原为每帧闭包
      if (a.brushT <= 0){
        a.brushWait -= dt;
        /* 被马车载着 / 在驾车 / 系马 / 拿草喂草的行程中不开新一轮刷马。
           刷马站位是**马此刻身侧**（groomGoals），不再写死坐标。 */
        if (a.brushWait <= 0 && w < 0.3 && !a.ride && rein < 0.05 && a.chore === 'idle' && !a.riteBusy){
          if (a.def.chores){
            const G4 = groomGoals(a.def.chores);
            if (G4){
              a.chore = 'toBrush';
              routeToHorse(a, G4.brush, G4.H, a.def.chores.speed);
            }
          } else a.brushT = 1e-4;
        }
      }
      let bw2 = 0;
      if (a.brushT > 0){
        a.brushT += dt;
        const u = Math.min(1, a.brushT / BRUSH.dur);
        bw2 = u < 0.10 ? ease01(u / 0.10) : (u < 0.90 ? 1 : 1 - ease01((u - 0.90) / 0.10));
        if (u >= 1){ a.brushT = 0; a.brushWait = nextWait(); }   // ⚠️ 收完必须重排间歇，否则会一轮接一轮
      }
      a.brushW = bw2;
      if (bw2 > 0.001){
        const st3 = Math.sin(a.brushT * 6.2832 * BRUSH.hz);
        (_SB[0] = BRUSH.elbow * bw2 - BRUSH.amp * st3 * bw2, _SB[1] = 0, _SB[2] = 0, setS('RightLowerArm'));
        (_SB[0] = BRUSH.wrist * bw2 + BRUSH.wAmp * st3 * bw2, _SB[1] = 0, _SB[2] = 0, setS('RightHand'));
        /* 握住刷柄：食指/中指弯、拇指内收（比端茶扣得更紧 —— 刷子要受力） */
        (_SB[0] = 0.95 * bw2, _SB[1] = 0, _SB[2] = 0, setS('RightIndexProximal'));
        (_SB[0] = 0.95 * bw2, _SB[1] = 0, _SB[2] = 0, setS('RightMiddleProximal'));
        (_SB[0] = 0.70 * bw2, _SB[1] = 0, _SB[2] = 0, setS('RightIndexIntermediate'));
        (_SB[0] = 0.70 * bw2, _SB[1] = 0, _SB[2] = 0, setS('RightMiddleIntermediate'));
        (_SB[0] = -0.62 * bw2, _SB[1] = 0, _SB[2] = 0, setS('RightThumbProximal'));
        (_SB[0] = -0.55 * bw2, _SB[1] = 0, _SB[2] = 0, setS('RightThumbIntermediate'));
        (_SB[0] = -0.36 * bw2, _SB[1] = 0, _SB[2] = 0, setS('RightThumbDistal'));
      }
    }
    /* ── 抚琴：两臂前伸下探到弦上（参数 QIN_ARM + QIN_HAND，反解口径见文件头）──────
       · 只在跪坐权重上来之后才伸手（过渡帧里手不会先去按空气）；
       · **拨弦叠在指节上、不叠在肘上**：肘一动整条手臂跟着上下摆 1~2cm，而指尖只离弦
         1.2cm ⇒ 会周期性地穿进弦里。改成食指/中指交替起点，手是稳的、只有指尖在动；
       · 左右手节奏不同（左手按弦慢、右手拨弦快），两个手不会像机器一样同步。 */
    if (o.qin && k > 0.2){
      const tt = _t + a.phase;
      for (const side of SIDES){
        const P = QIN_ARM[side], H = QIN_HAND[side];
        (_SB[0] = P.sx, _SB[1] = P.sy, _SB[2] = P.sz, setS(_BN[side].UpperArm));
        (_SB[0] = P.ex, _SB[1] = P.ey || 0, _SB[2] = P.ez || 0, setS(_BN[side].LowerArm));
        (_SB[0] = H.hx, _SB[1] = H.hy, _SB[2] = H.hz, setS(_BN[side].Hand));
        const osc = Math.sin(tt * P.rate * 6.2832);
        (_SB[0] = H.curl + P.pluck * Math.max(0, osc), _SB[1] = 0, _SB[2] = 0, setS(_BN[side].IndexProximal));
        (_SB[0] = H.curl + P.pluck * Math.max(0, -osc), _SB[1] = 0, _SB[2] = 0, setS(_BN[side].MiddleProximal));
        (_SB[0] = H.mid, _SB[1] = 0, _SB[2] = 0, setS(_BN[side].IndexIntermediate));
        (_SB[0] = H.mid, _SB[1] = 0, _SB[2] = 0, setS(_BN[side].MiddleIntermediate));
        (_SB[0] = H.thumb, _SB[1] = 0, _SB[2] = 0, setS(_BN[side].ThumbProximal));
        (_SB[0] = H.thumb * 0.9, _SB[1] = 0, _SB[2] = 0, setS(_BN[side].ThumbIntermediate));
        (_SB[0] = H.thumb * 0.6, _SB[1] = 0, _SB[2] = 0, setS(_BN[side].ThumbDistal));
      }
    }
    /* ── 对弈：一只手落到盘面、每 4.5~9s 落一次子 ─────────────────────────────
       · 两只手的基准角在 GO_ARM 里**各自反解**（不镜像，理由同抚琴）；
       · "落子"只动肘/腕/指的一点点（手走 ~5cm），头跟着点一下 ——
         真人是手腕轻轻放下，不是整条手臂抬起来砸下去。 */
    if (o.go && st2 > 0.2){
      const A = GO_ARM[o.go] || GO_ARM.go1;
      a.placeWait -= dt;
      if (a.placeWait <= 0 && a.placeT <= 0){
        a.placeT = 1e-4;
        a.placeWait = o.placeEvery[0] + (o.placeEvery[1] - o.placeEvery[0]) * det(a.placeN++ + a.phase * 7.3);
      }
      let place = 0;
      if (a.placeT > 0){
        a.placeT += dt;
        const u = Math.min(1, a.placeT / 1.4);
        place = Math.sin(u * Math.PI);          // 0→1→0
        if (u >= 1) a.placeT = 0;
      }
      for (const side of SIDES){
        const P = A[side];
        if (!P) continue;
        const d = P.place ? place : 0;
        (_SB[0] = P.sx - 0.05 * d, _SB[1] = P.sy, _SB[2] = P.sz, setS(_BN[side].UpperArm));
        (_SB[0] = P.ex + 0.10 * d, _SB[1] = 0, _SB[2] = 0, setS(_BN[side].LowerArm));
        (_SB[0] = P.hx - 0.20 * d, _SB[1] = P.hy, _SB[2] = P.hz, setS(_BN[side].Hand));
        (_SB[0] = P.curl - 0.18 * d, _SB[1] = 0, _SB[2] = 0, setS(_BN[side].IndexProximal));
        (_SB[0] = P.curl - 0.18 * d, _SB[1] = 0, _SB[2] = 0, setS(_BN[side].MiddleProximal));
        (_SB[0] = P.mid, _SB[1] = 0, _SB[2] = 0, setS(_BN[side].IndexIntermediate));
        (_SB[0] = P.mid, _SB[1] = 0, _SB[2] = 0, setS(_BN[side].MiddleIntermediate));
        (_SB[0] = P.thumb, _SB[1] = 0, _SB[2] = 0, setS(_BN[side].ThumbProximal));
        (_SB[0] = P.thumb * 0.9, _SB[1] = 0, _SB[2] = 0, setS(_BN[side].ThumbIntermediate));
        (_SB[0] = P.thumb * 0.6, _SB[1] = 0, _SB[2] = 0, setS(_BN[side].ThumbDistal));
      }
    }
    /* ── 作揖（S2）：两手在胸前合拢 + 躯干前俯 ─────────────────────────────────
       权重 = 导演层的 bowW（0→1→0，起落各 0.7s）。只对参与迎客的两个人生效。
       ⚠️ 手位用**线性插值**从"垂手基线"过渡到 BOW 的角：bowW 自己是 ease01，
          再叠非线性会读成"弹一下"。
       ⚠️ 躯干前俯不在这里写 —— 下面的 Chest/Spine/Head 是同一批骨的最后一次写入，
          这里再 set 一遍会被覆盖（本项目踩过"设了没生效"的坑）。 */
    const bw = (a.def.id === VISIT.hostId || a.def.id === VISIT.guestId) ? VISIT.bowW : 0;
    if (bw > 0.001){
      const L = BOW.L, Rr = BOW.R, wb = bw;
      const hbL = handBase('Left'), hbR = handBase('Right');
      const exB = relaxed ? relaxed.ex : 0;
      (_SB[0] = armBaseX() * (1 - wb) + L.sx * wb, _SB[1] = L.sy * wb, _SB[2] = armBaseZ('Left') * (1 - wb) + L.sz * wb, setS('LeftUpperArm'));
      (_SB[0] = armBaseX() * (1 - wb) + Rr.sx * wb, _SB[1] = Rr.sy * wb, _SB[2] = armBaseZ('Right') * (1 - wb) + Rr.sz * wb, setS('RightUpperArm'));
      (_SB[0] = BOW.ex * wb + exB * (1 - wb), _SB[1] = 0, _SB[2] = 0, setS('LeftLowerArm'));
      (_SB[0] = BOW.ex * wb + exB * (1 - wb), _SB[1] = 0, _SB[2] = 0, setS('RightLowerArm'));
      (_SB[0] = BOW.hand * wb + hbL[0] * (1 - wb), _SB[1] = hbL[1] * (1 - wb), _SB[2] = hbL[2] * (1 - wb), setS('LeftHand'));
      (_SB[0] = BOW.hand * wb + hbR[0] * (1 - wb), _SB[1] = hbR[1] * (1 - wb), _SB[2] = hbR[2] * (1 - wb), setS('RightHand'));
      /* 手指并拢虚握：拱手读的是"两只袖子并在一起"，指节只做"收"不张开 */
      for (const sd of SIDES){
        (_SB[0] = BOW.curl * wb, _SB[1] = 0, _SB[2] = 0, setS(_BN[sd].IndexProximal));
        (_SB[0] = BOW.curl * wb, _SB[1] = 0, _SB[2] = 0, setS(_BN[sd].MiddleProximal));
        (_SB[0] = BOW.mid * wb, _SB[1] = 0, _SB[2] = 0, setS(_BN[sd].IndexIntermediate));
        (_SB[0] = BOW.mid * wb, _SB[1] = 0, _SB[2] = 0, setS(_BN[sd].MiddleIntermediate));
        (_SB[0] = BOW.thumb * wb, _SB[1] = 0, _SB[2] = 0, setS(_BN[sd].ThumbProximal));
        (_SB[0] = BOW.thumb * 0.9 * wb, _SB[1] = 0, _SB[2] = 0, setS(_BN[sd].ThumbIntermediate));
        (_SB[0] = BOW.thumb * 0.6 * wb, _SB[1] = 0, _SB[2] = 0, setS(_BN[sd].ThumbDistal));
      }
    }
    /* ── 挥手送别：右手举过头顶、左右摆 ───────────────────────────────────────
       权重 = 导演层的 waveW（0→1→0）；只对主人生效（见 WAVE 注释的角度来历）。 */
    const ww = (a.def.id === VISIT.hostId) ? (VISIT.waveW || 0) : 0;
    if (ww > 0.001){
      const sw2 = Math.sin(_t * WAVE.freq) * ww;
      const hbR = handBase('Right');
      const exB = relaxed ? relaxed.ex : 0;
      (_SB[0] = armBaseX() * (1 - ww) + WAVE.sx * ww, _SB[1] = 0, _SB[2] = armBaseZ('Right') * (1 - ww) + (WAVE.sz + WAVE.ampZ * sw2) * ww, setS('RightUpperArm'));
      (_SB[0] = exB * (1 - ww) + (WAVE.ex + WAVE.ampY * sw2) * ww, _SB[1] = 0, _SB[2] = 0, setS('RightLowerArm'));
      (_SB[0] = hbR[0] * (1 - ww) + WAVE.hz * ww, _SB[1] = hbR[1] * (1 - ww), _SB[2] = hbR[2] * (1 - ww), setS('RightHand'));
      /* 手掌摊开（垂手基准是半握）：挥手要能看出是一只张开的手 */
      for (let i = 0; i < WAVE_FINGERS.length; i++){      // 表已提到模块级（原每帧新建 7 个数组 + 拼串）
        const f = WAVE_FINGERS[i];
        (_SB[0] = f[1] + (f[2] - f[1]) * ww, _SB[1] = 0, _SB[2] = 0, setS(f[0]));
      }
    }
    /* 自然垂放的右手：掌心转回身体一侧。只在右手**没有在做事**时覆盖；
       这些动作的手位都是按原基准反解的，不能一起翻（抚琴会变成手背压弦）。 */
    const rightBusy = o.qin || o.go || a.scrollW > 0.001 || (a.offerW || 0) > 0.001
      || (a.sipW || 0) > 0.001 || a.brushW > 0.05 || a.hayHeld
      || (a.coachW || 0) > 0.05 || (a.tieW || 0) > 0.05 || bw > 0.001 || ww > 0.001;
    if (!rightBusy && a.bones.RightHand && a.base.RightHand){
      a.bones.RightHand.quaternion.copy(a.base.RightHand).premultiply(_palmFixR);
    }
    /* lean / headDown：马夫"看着马吃草"那种前俯，只动躯干和头（手臂不动）。
       品茶时头跟着低一点（a.sipW 是抬盏的权重，0~1）—— 人把盏送到嘴边时一定会低头。
       刷马时**直起身来**（前俯按 1−brushW 收掉）、低头盯着刷子。
       作揖再叠一层前俯（BOW.lean）：这是"礼"的主体，手臂只是配合。 */
    const lean = (o.lean || 0) * (1 - a.brushW) * (1 - a.coachW) + BOW.lean * bw + 0.42 * a.grabW
               + 0.10 * a.brushW   // 刷马时整个人往前靠一点：只动小臂看不出动作，躯干跟随才读得出来
               + BOW.lean * (a.riteBowW || 0) + 0.42 * (a.riteStoopW || 0);   // 礼仪：门房/书童作揖前俯、马夫俯身放桶（全关时恒 +0）
    const hd = (o.headDown || 0) * (1 - a.brushW) * (1 - a.coachW) + (o.tea ? a.sipW * 0.12 : 0) + BRUSH.headDown * a.brushW
             + SCROLL.headDown * a.scrollW + BOW.head * bw + 0.22 * a.grabW
             + BOW.head * (a.riteBowW || 0) + 0.22 * (a.riteStoopW || 0);
    (_SB[0] = o.breath * b + 0.02 * w + lean + cs.lean * st2 * (a.def.sitLeanK || 1), _SB[1] = -GAIT.chestYaw * sw * w, _SB[2] = o.sway * Math.sin(_t * 0.7 + a.phase), setS('Chest'));
    (_SB[0] = o.breath * 0.5 * b + lean * 0.45, _SB[1] = -GAIT.chestYaw * 0.5 * sw * w, _SB[2] = 0, setS('Spine'));
    (_SB[0] = 0.012 * Math.sin(_t * 0.5 + a.phase) + hd, _SB[1] = o.head * h, _SB[2] = 0, setS('Head'));
    (_SB[0] = 0.008 * Math.sin(_t * 0.5 + a.phase + 0.7) + hd * 0.45, _SB[1] = 0.4 * o.head * h, _SB[2] = 0, setS('Neck'));

    /* ── 坐姿/裙骨（k=跪坐权重）────────────────────────────────────────────
       ① 髋骨沿自身"下"轴下沉（不动 holder —— 它原点在地面）；
       ② 小腿/脚/脚趾骨缩到 0.10：跪坐时鞋与裤脚会从袍摆下伸出来，收进袍里；
       ③ 裙摆：走路的摆动（世界横向轴）+ 跪坐时前襟前翻，长度压缩、径向撑开。
       ⚠️ 缩放**每帧无条件写**（k=0 时写 1），否则切回站姿时腿还是缩着的。 */
    const hb = a.bones['Hips'];
    if (hb && a.hipsRest){
      hb.position.copy(a.hipsRest).addScaledVector(a.hipsDown, KNEEL.drop * k + cs.drop * st2);
    }
    const legS = 1 - (1 - KNEEL.footScale) * k;
    for (const n of LEG_SCALE_BONES){
      const bb = a.bones[n];
      if (bb) bb.scale.setScalar(legS);
    }
    if (a.skirt.length){
      const twoSeg = !!a.skirt[0].b;
      /* 两种坐姿各自压缩裙长、径向撑开；互斥 ⇒ 两段的系数相乘就等于取其一。
         跪坐髋到地 0.46（裙长要压到 0.55）、坐凳 0.54（压到 0.60）。 */
      const sq = twoSeg ? Math.sqrt : skirtIdent;   // 原为每帧闭包；Math.sqrt 与恒等两选一，结果逐位相同
      /* 2026-10-27：走路时裙摆**跟着腿走**。
         原先 6 片共用同一个角度（整条裙子像钟摆前后晃），摆出去的那条腿会从裙下钻出来
         —— 实测客人走路时右小腿/鞋从袍摆缺口露出约 0.2m（outputs/_diag/pose-qa/guest-feet.png，
         放大后能看到一条肉色的小腿）。改成：每片按它所在的那一侧跟着**同侧腿**的相位摆，
         前片跟得多、后片跟得少；同时裙摆加长 5%、放宽 8%（长袍走路本来就会被腿撑开）。 */
      const lenE = (1 + (sq(KNEEL.skirtLen) - 1) * k) * (1 + (sq(cs.skirtLen) - 1) * st2) * (1 + 0.05 * w);
      /* ⚠️ 2026-10-29 第三次加大走路时的撑开量：0.22 → 0.30。
         量的结果（outputs/_diag/body-2026-10-29：160 帧走姿、511 个"腿 vs 裙摆"样本）：
         **60% 的样本里小腿比最近的裙摆点还靠后，最深 0.106m** —— 也就是老黄看到的
         "袍背小腿位置穿模、露出黑影"（那不是影子，是深色**绑腿/鞋**从袍面里顶出来）。
         腿摆是 ±amp·L（≈0.20m），裙摆原来只跟到 0.76×amp ⇒ 差出来的那 5~10cm 就是窗口。 */
      const radE = (1 + (KNEEL.skirtRad - 1) * k) * (1 + (cs.skirtRad - 1) * st2) * (1 + 0.30 * w);
      /* 下段的翻转方向：跪坐 0.96（几乎对折回去）、坐凳 1.00（回到竖直、垂在膝前）
         ⚠️ 2026-10-29 试过"走路时让下段只回摆三成（swap→0.30）"，量出来**没有差别**
            （CPU 蒙皮逐顶点：最深顶出 4.4cm → 3.9cm，属相位噪声），但它会让下摆真的
            荡起来、把袍背的开衩撕得更开（出图里那道黑缝更高）⇒ **撤回**，保持原口径。
            这一条的真因见上面对 sway 的注释：能加的力臂只有髋→膝那 0.4m，
            再往上加只能换"改裙骨权重 / 改抬腿幅度"，不是调系数能解决的。 */
      const swap = k + st2 > 1e-4 ? (k * KNEEL.kneeSwap + st2 * cs.kneeSwap) / (k + st2) : 1;
      for (const sk of a.skirt){
        const front = Math.cos(sk.ang);                       // 0° = 正前 ⇒ 1
        const legSw = Math.sin(sk.ang) >= 0 ? sw : -sw;        // 跟同侧的腿（Left=+amp·sw）
        /* ⚠️ 2026-10-28 老黄："主人走路时脚和长袍有穿模"。量出来的真因是**后片几乎不摆**：
           原式 (0.55 + 0.45·front) 在后片（front=−1）只剩 **0.10 倍** ⇒ 摆动 0.03rad，
           而腿在同一时刻往后摆 0.27rad、脚在髋下 0.85m 处要挪 0.23m ⇒ 后腿直接把袍面顶穿
           （出图里那只黑鞋是从蓝袍背面戳出来的）。改成 (0.78 + 0.22·front)：
           前片 1.0、后片 0.56，前后都跟着腿走；总系数 1.35 让摆幅略大于腿摆幅。
           ⚠️ 2026-10-29 老黄再报"袍背小腿位置穿模、黑影，右脚比左脚明显"。
              换了正确的量法（outputs/_diag/skirt-skin-2026-10-29：CPU 蒙皮逐顶点、按
              主导骨分"腿/裙摆"、按 (x,y) 分箱比 z）才看清：**残余只有 1 个顶点、4.4cm**
              （在鞋后跟那一角），并不是"一大块黑"。把它压到 3.9cm 靠的是这两处：
              后片权重 0.56→0.88（(0.94+0.06·front)）、总系数 1.35→1.44、走路径向
              1.22→1.30（见 radE）。再往上加没有意义 —— 两段裙的下段按 −th 回摆、
              能加的力臂只有髋→膝 0.4m，而脚同一时刻要走 0.24m（实测把下段改成只回摆
              三成也几乎不变）。要根治得改裙骨权重或抬腿幅度，不在这条式子上了。 */
        /* 侧片少跟（2026-10-30 第 0 周热修"裙摆不再侧翻"）：±号按 sin(ang) 分边 ⇒
           两片侧片互为**反相**，而 10-28 之后它们的跟随权重被提到 0.94（几乎全幅）——
           三片向前、一片向后的下摆每步拧一次，走起来读作"裙摆往一边翻"。
           修法只动侧片：系数乘 (1 − 0.45·(1−|front|))，前/后片（|front|≈1）**原样保留**
           （0.94±0.06·front 是 10-29 按袍背穿模实测定的数，不能动），侧片压到 0.55 倍
           —— 侧片本来只该给腿让位，不需要跟着腿前后荡。 */
        const panelW = (0.94 + 0.06 * front) * (1 - 0.45 * (1 - Math.abs(front)));
        const sway = w * a.amp * 1.44 * legSw * panelW;
        /* 跪坐：前襟整片前翻（0.55+0.55·front）。
           坐凳：前襟要**压在平放的大腿上**（1.0·front），后片只轻带一点（0.18）——
                 后片跟着前翻会让裙摆从凳子背后翘起来，读成"裙子掀了"。
           ⚠️ 2026-11-02 老黄："主客坐下后跟座椅穿模"。侧片（front≈0）原来只掀 0.18，
              坐进太师椅时两片侧摆笔直垂到座面以下，正好**穿过扶手与椅腿**（出图
              outputs/_diag/hall-sit/host-side.png：一片蓝布从扶手外侧垂到地面）。
              椅子内宽只有 0.52m，靠收窄裙摆救不回来（人坐下后袍宽本来就有 0.6+），
              只能让侧片也抬到大腿高度：补 0.45·(1−|front|)，侧片 0.18→0.63，
              前片仍是 1.18、后片仍是 0.18 —— 前襟压腿、后片贴椅背的口径都不变。
              ⚠️ 这个量走 `cs.sideLift`（只有 HALL_SIT 填），**不能写死常数**：
                 写死会让石桌对弈那两位的侧摆也一起抬起来（重播基线立刻报出差异）。 */
        const th = sway
          - k * KNEEL.lift * (0.55 + 0.55 * front)
          - st2 * cs.lift * (0.18 + 1.00 * Math.max(0, front) + (cs.sideLift || 0) * (1 - Math.abs(front)));
        const ba = a.bones[sk.a], ra = a.base[sk.a];
        if (ba && ra){
          q.setFromAxisAngle(sk.axis, th);
          ba.quaternion.copy(ra).multiply(q);
          ba.scale.set(radE, lenE, radE);
        }
        if (sk.b){
          const bb2 = a.bones[sk.b], rb = a.base[sk.b];
          if (bb2 && rb){
            q.setFromAxisAngle(sk.axis, -th * swap);
            bb2.quaternion.copy(rb).multiply(q);
            /* 2026-12-10 太师椅"袍摆穿座板"（seat-edge 边段实测：主人 1400+ 条、客人 700+ 条三角边
               横穿座板，几乎全是 Skirt*b 下段）：侧片/后片的下段从髋下**竖直垂穿座面**。真布料会被
               臀部压在座面上、堆在身后，所以坐太师椅时把侧/后片的下段按 hemTuck 收短
               （前片 front≥0.5 不收，仍盖过膝头垂到小腿；侧片收一半；后片全收）。只有 HALL_SIT 填，
               石桌鼓凳/车厢等其它坐姿不受影响（重播基线可证）。 */
            const tuckW = cs.hemTuck ? st2 * Math.min(1, Math.max(0, 0.5 - front)) : 0;
            const lenB = lenE * (1 - (1 - (cs.hemTuck || 1)) * tuckW);
            bb2.scale.set(radE, lenB, radE);
          }
        }
      }
    }
    /* 号衣腰带跟髋骨（同下面几件道具：先刷一次矩阵再摆） */
    if (a.belt) updateGroomBelt(a);
    /* 礼仪·奉茶：书童手里那只盏（同主人茶盏的摆法：腕 + 正前 TEA_CUP_FWD+5cm、上 7cm，姿态恒竖直） */
    if (a.riteCup){
      const wr = a.bones.RightHand;
      a.riteCup.visible = !!a.riteCupOn && !!wr;
      if (a.riteCupOn && wr){
        a.holder.updateMatrixWorld(true);
        wr.getWorldPosition(_cupV);
        const yw = a.holder.rotation.y;
        _cupV.x += Math.sin(yw) * (TEA_CUP_FWD + 0.05);
        _cupV.z += Math.cos(yw) * (TEA_CUP_FWD + 0.05);
        _cupV.y += 0.07;
        a.holder.worldToLocal(_cupV);
        a.riteCup.position.copy(_cupV);
      }
    }
    /* 礼仪·接马：左手拎桶（桶口在腕下 2cm）；放桶时从手里线性落到地上的放置点 */
    if (a.riteBucket){
      const wl = a.bones.LeftHand;
      if (wl){
        a.holder.updateMatrixWorld(true);
        wl.getWorldPosition(_cupV);
        _cupV.y -= 0.28;
        const u = a.riteBucketU || 0;
        if (u > 0 && RITE.bucketPt){
          _cupV.x += (RITE.bucketPt[0] - _cupV.x) * u;
          _cupV.z += (RITE.bucketPt[1] - _cupV.z) * u;
          _cupV.y += (RITE.bucketY - _cupV.y) * u;
        }
        a.riteBucket.position.copy(_cupV);
        a.riteBucket.rotation.y = a.yaw;
      }
    }
    /* 正堂端坐手臂 IK（见 hallArmIK）：只管主客在堂上坐着、手里没卷轴的时候
       ⚠️ 2026-12-10 复核修：原来还要求 `a.seatY !== undefined`，而 'sit'→'rise' 那一帧
          seatY 被清空（见 tickVisit 的 rise 分支）⇒ IK 一刀切断，手臂从 IK 姿态瞬跳回
          SIT_ARM 欧拉姿态，实测四只手腕同帧跳 6~8cm。而这个条件本来就是多余的：
          hallArmIK 的权重 `wt = st2` 已经在做"坐→站"的 slerp 淡出，seatY 只是把淡出掐死。
          （石桌对弈的 go1/go2 本来就靠 `!o.go` 排除，与 seatY 无关。） */
    a._hallIK = false;
    if ((a.def.id === 'scholar' || a.def.id === 'guest') && !a.ride && !a.trip && st2 > 1e-3
        && !(a.scrollW > 0.001) && !o.qin && !o.go){
      a.holder.updateMatrixWorld(true);
      const ow = a.offerW || 0, sipBusy = (a.sipW || 0) > 0.001 && ow < 1e-3;
      a._gripW = 0;
      a._hallIK = true;
      hallArmIK(a, 'Left', st2, 0);
      if (!sipBusy) hallArmIK(a, 'Right', Math.max(st2, ow > 1e-3 ? 1 : 0), ow > 1e-3 ? Math.min(1, ow / 0.88) : 0);
    }
    if (!a._hallIK && a._fingerTouched){
      fingerReset(a, 'Left'); fingerReset(a, 'Right');
      a._fingerTouched = false;
    }
    /* 茶盏跟手：位置 = 腕 + 人物正前方 9cm + 上 2cm（摆到袖口之外，否则被长袖吞掉），
       姿态恒竖直（盏里的水面不斜）。
       ⚠️ 必须先 updateMatrixWorld —— 上面刚写完骨骼四元数，矩阵还是上一帧的
          （不刷就会"盏比手慢一帧"，抬盏那段最明显）。 */
    if (a.cup){
      const wr = a.bones.RightHand;
      /* 捧卷轴时盏收起来（两种手位互斥；不收起会"两手捧着卷轴、腕上还挂着盏"） */
      /* 捧卷时盏收起来：手里不能同时有卷轴和茶盏；
         ⭐ 但**迎客举盏（S4）例外** —— 那时卷轴已经收进袖里（scrollW=0），
         手里只有盏，必须让它露出来，否则"奉茶"只有手没有盏。 */
      a.cup.visible = a.def.idle.tea ? (!o.scroll || a.scrollPhase === 2 || (a.offerW || 0) > 0.001)
        : (a.offerW || 0) > 0.001;                 // 客人没有自饮那套：盏只在堂上举盏时出现（四改）
      if (wr){
        a.holder.updateMatrixWorld(true);
        wr.getWorldPosition(_cupV);
        const yw = a.holder.rotation.y;
        /* 自己喝茶时盏贴近腕口（9cm）；**奉茶（offerW）时再往前 +5cm、往上 +5cm** ——
           否则盏正好落在袖口里，画面上只看到一截白袖子、读不出"端着一盏茶"
           （实测：world 手腕 (−1.26,1.944,−13.30) 与盏 (−1.27,1.96,−13.21) 只差 9cm）。
           这套骨架没有前臂旋前，掌心朝不了上，所以只能靠"把盏推离袖口"来让它露出来。 */
        const ow = a.offerW || 0;
        _cupV.x += Math.sin(yw) * (TEA_CUP_FWD + 0.05 * ow);
        _cupV.z += Math.cos(yw) * (TEA_CUP_FWD + 0.05 * ow);
        _cupV.y += 0.02 + 0.05 * ow;
        /* 堂上托盏（hallArmIK 写的 _gripPos）：盏底直接落在掌心上，不再"腕前推 14cm 悬空" */
        const gw = (a.seatY !== undefined && a._gripPos) ? (a._gripW || 0) : 0;
        if (gw > 1e-3) _cupV.lerp(a._gripPos, Math.min(1, gw / 0.5));
        a.holder.worldToLocal(_cupV);
        a.cup.position.copy(_cupV);
      }
    }
    /* 刷子跟手：位置 = 腕 + 前臂方向 10cm；朝向 = 前臂方向（局部 +Z 指出去）
       ⇒ 刷面正对马身、随肘/腕一起动。同一帧里刷完骨骼才摆，理由同茶盏。 */
    if (a.brush){
      const wr = a.bones.RightHand, el = a.bones.RightLowerArm;
      const show = a.brushW > 0.04 && !!wr && !!el;
      a.brush.visible = show;
      if (show){
        a.holder.updateMatrixWorld(true);
        wr.getWorldPosition(_brV);
        el.getWorldPosition(_brE);
        _brV.sub(_brE);
        if (_brV.lengthSq() < 1e-8) _brV.set(1, 0, 0);
        _brV.normalize();                        // 前臂方向（世界）
        wr.getWorldPosition(_brE).addScaledVector(_brV, BRUSH.fwd);
        a.holder.worldToLocal(_brE);
        a.brush.position.copy(_brE);
        a.holder.getWorldQuaternion(_brQ2).invert();
        _brQ.setFromUnitVectors(_brZ, _brV).premultiply(_brQ2);
        a.brush.quaternion.copy(_brQ);
      }
    }
    /* 卷轴跟手：位置 = 两腕中点，X 轴 = 左腕→右腕，法线 = 前上方（纸面上仰 24°）。
       与茶盏/马刷同一条：先刷骨骼矩阵、再摆道具（否则道具比手慢一帧）。
       宽度按**实测手距**缩放（反解出的两手相距 0.268m ≠ 目标 0.31m），
       这样两端木轴始终落在两只手掌心里。 */
    if (a.scroll){
      const wl = a.bones.LeftHand, wr2 = a.bones.RightHand;
      const show = a.scrollW > 0.04 && !!wl && !!wr2;
      a.scroll.visible = show;
      if (show){
        a.holder.updateMatrixWorld(true);
        wl.getWorldPosition(_scL);
        wr2.getWorldPosition(_scR);
        _scC.copy(_scL).add(_scR).multiplyScalar(0.5);
        _scX.copy(_scR).sub(_scL);
        const spanW = Math.max(0.02, _scX.length());
        _scX.multiplyScalar(1 / spanW);
        const yw2 = a.holder.rotation.y;
        _scF.set(Math.sin(yw2), 0, Math.cos(yw2));                 // 人物正前（世界）
        _scY.set(0, Math.cos(SCROLL.tilt), 0).addScaledVector(_scF, -Math.sin(SCROLL.tilt));
        _scY.addScaledVector(_scX, -_scX.dot(_scY)).normalize();   // 与 X 正交（纸面才不平）
        _scZ.crossVectors(_scX, _scY).normalize();
        a.holder.worldToLocal(_scC);
        a.scroll.position.copy(_scC);
        _scM.makeBasis(_scX, _scY, _scZ);
        _scQ.setFromRotationMatrix(_scM);
        a.holder.getWorldQuaternion(_scQ2).invert();
        a.scroll.quaternion.copy(_scQ).premultiply(_scQ2);
        a.scroll.scale.set(Math.min(SCROLL.fwdMax, Math.max(SCROLL.fwdMin, spanW / SCROLL.span)), 1, 1);
      }
    }
    /* 草把跟手：**竖直**立在左手里（位置 = 腕位 + 上 5cm，朝向 = 世界上方 + 轻靠向身体），
       不跟前臂方向 —— 垂手时前臂朝下，跟它走草把就朝地了。
       同茶盏/马刷/卷轴：先刷骨骼矩阵再摆道具。 */
    if (a.hay){
      const wl = a.bones.LeftHand;
      // ④ 马夫驾车时手握缰绳，不应再抱着草料（VISCAR 驾车段 + 任何 ride 状态）
      const driving = !!a.ride || (a.tieW && a.tieW > 0.05) || (a.coachW && a.coachW > 0.05);
      a.hay.visible = !!wl && !driving && a.hayHeld;
      if (wl){
        a.holder.updateMatrixWorld(true);
        wl.getWorldPosition(_hyE);
        const feeding = a.chore === 'feed';
        _hyE.y += feeding ? HAY_ARM.up : 0.05;
        const yw2 = a.holder.rotation.y;
        const out = feeding ? HAY_ARM.out : 0.10;
        _hyE.x += Math.sin(yw2) * out;
        _hyE.z += Math.cos(yw2) * out;
        a.holder.worldToLocal(_hyE);
        a.hay.position.copy(_hyE);
        _hyQ2.setFromAxisAngle(_hyY, yw2).invert();
        if (feeding){
          /* 喂草时草梢朝马嘴斜伸（略向下），不再竖着塞进马颈。
             站位/手位按实测口鼻定位，草梢停在嘴前；路上拿草仍保持竖直。 */
          _hyF.set(Math.sin(yw2) * 0.94, -0.34, Math.cos(yw2) * 0.94).normalize();
          _hyF.applyQuaternion(_hyQ2);
          a.hay.quaternion.setFromUnitVectors(_hyY, _hyF);
        } else {
          _hyF.set(Math.sin(yw2), 0, Math.cos(yw2));
          _hyQ.setFromAxisAngle(_hyF, -HAY_ARM.lean);
          a.hay.quaternion.copy(_hyQ2).multiply(_hyQ);
        }
      }
    }
  }
}

export function tickActors(dt){
  if (!ACTORS.length) return;
  /* 单步仍不超过 50ms，但不能丢掉同一帧剩下的时间，否则低帧率时人物比环境慢一半。 */
  let remaining = Math.min(Math.max(dt, 0), 0.1);
  while (remaining > 1e-6){
    const d = Math.min(remaining, 0.05);
    _t += d;
    advance(d);
    remaining -= d;
  }
}

/* ── 闲时小动作（2026-11-27，纯函数见 16a fidgetPick）─────────────────────────────
   11-loop 每帧：actorFidgetUndo() → tickActors → actorFidgetApply(dt)。Undo 把上一帧叠上去的增量
   原样还回（存的是叠之前的四元数），所以 advance() 永远看到"没有小动作"的骨骼 —— sim / 重播基线
   不调这两个函数，逐帧不变。门禁环境（webdriver）默认关，?fidget=1 强开、?fidget=0 强关。 */
const FIDGET_ON = (() => {
  try {
    const m = /[?&]fidget=([01])/.exec(location.search);
    if (m) return m[1] === '1';
    return !navigator.webdriver;
  } catch { return false; }
})();
const FIDGET_BONES = ['Head', 'Neck', 'Spine', 'Chest', 'LeftLowerArm', 'RightLowerArm'];
const _fgState = new Map();          // actor → { n, wait, cur, t, g, saved: Quaternion[], applied }
const _fgE = new THREE.Euler(), _fgQ = new THREE.Quaternion();
function fidgetBusy(a){
  const o = a.def.idle || {};
  return !a.holder.visible || a.moveW > 0.02 || a.ride || a.trip || a.hopT > 0 || o.qin || o.go
    || a.scrollW > 0.001 || (a.offerW || 0) > 0.001 || (a.sipW || 0) > 0.001 || a.brushW > 0.05 || a.hayHeld
    || (a.coachW || 0) > 0.05 || (a.tieW || 0) > 0.05 || (a.grabW || 0) > 0.01
    || (a.riteBowW || 0) > 0.001 || (a.riteStoopW || 0) > 0.001
    || ((a.def.id === VISIT.hostId || a.def.id === VISIT.guestId) && ((VISIT.bowW || 0) > 0.001 || (VISIT.waveW || 0) > 0.001));
}
function fgAdd(a, name, x, y, z){
  const b = a.bones[name];
  if (!b) return;
  _fgQ.setFromEuler(_fgE.set(x, y, z, 'XYZ'));
  b.quaternion.multiply(_fgQ);
}
export function actorFidgetUndo(){
  for (const [a, st] of _fgState){
    if (!st.applied) continue;
    for (let i = 0; i < FIDGET_BONES.length; i++){ const b = a.bones[FIDGET_BONES[i]]; if (b) b.quaternion.copy(st.saved[i]); }
    st.applied = false;
  }
}
export function actorFidgetApply(dt){
  if (!FIDGET_ON || !ACTORS.length) return;
  for (const a of ACTORS){
    let st = _fgState.get(a);
    if (!st){
      const seed = Math.round((a.def.idle.phase || 0) * 1000) + a.def.id.length * 7919;
      st = { seed, n: 0, wait: 4 + det(seed) * 6, cur: null, t: 0, g: 0, applied: false,
             kinds: fidgetKindsFor(a.def.id), saved: FIDGET_BONES.map(() => new THREE.Quaternion()) };
      _fgState.set(a, st);
    }
    const busy = fidgetBusy(a);
    st.g += ((busy ? 0 : 1) - st.g) * Math.min(1, dt * 3);
    if (!st.cur){
      if (!busy){ st.wait -= dt; if (st.wait <= 0){ st.cur = fidgetPick(st.seed, st.n++, st.kinds); st.t = 0; } }
      continue;
    }
    st.t += dt;
    const u = st.t / st.cur.dur;
    if (u >= 1){ st.wait = st.cur.wait; st.cur = null; continue; }
    const seated = a.sitW > 0.1 || a.kneelW > 0.1;
    const k = st.cur.kind;
    if (seated && (k === 'shift' || k === 'sleeve')) continue;   // 坐着不换脚；坐姿手位多在案上，不整袖
    const e = fidgetEnv(u) * st.g, sg = st.cur.sign;
    if (e < 1e-4) continue;
    for (let i = 0; i < FIDGET_BONES.length; i++){ const b = a.bones[FIDGET_BONES[i]]; if (b) st.saved[i].copy(b.quaternion); }
    st.applied = true;
    if (k === 'turn'){ fgAdd(a, 'Head', 0, 0.30 * sg * e, 0); fgAdd(a, 'Neck', 0, 0.12 * sg * e, 0); }
    else if (k === 'lookUp'){ fgAdd(a, 'Head', -0.16 * e, 0.05 * sg * e, 0); fgAdd(a, 'Neck', -0.06 * e, 0, 0); }
    else if (k === 'sleeve'){
      /* 两肘轮流微屈（前半左、后半右，sign 定先后），低头看袖 */
      const l = e * (u < 0.5 ? 1 : 0.35), r = e * (u < 0.5 ? 0.35 : 1);
      fgAdd(a, sg > 0 ? 'LeftLowerArm' : 'RightLowerArm', 0.22 * l, 0, 0);
      fgAdd(a, sg > 0 ? 'RightLowerArm' : 'LeftLowerArm', 0.22 * r, 0, 0);
      fgAdd(a, 'Head', 0.10 * e, 0, 0);
    } else {   // shift 换脚：重心移到一侧 —— 脊侧倾、胸回正一半
      fgAdd(a, 'Spine', 0, 0, 0.045 * sg * e); fgAdd(a, 'Chest', 0, 0, -0.025 * sg * e);
    }
  }
}
export function actorFidgetState(){
  const out = [];
  for (const [a, st] of _fgState) out.push({ id: a.def.id, n: st.n, kind: st.cur ? st.cur.kind : null, g: +st.g.toFixed(2) });
  return { on: FIDGET_ON, list: out };
}

/* 探针用：把 sim 快进 seconds 秒（软件渲染只有 1~3fps，实时等 6s 只走了 0.2s 的 sim）。
   与 tickActors 走同一份 advance()，不吃随机数、不改环境。 */
/* 调试 / 截图：立刻让夫人到第 5 站驻足、冷却清零 ⇒ 下一步就去荡秋千（导演层未启用时无效果）。返回当前相位。 */
export function actorSwingKick(){
  const M = actorRef('madam');
  if (M && SWG.st === 'off'){ M.pos.x = SWING_STOP[0]; M.pos.z = SWING_STOP[1]; M.waitT = 3; SWG.cool = 0; }
  return { on: SWING_DIR_ON && !!HOOKS.swingSpec, st: SWG.st, theta: +SWG.theta.toFixed(3) };
}
export function actorStep(seconds, quantum){
  if (!ACTORS.length) return;
  const q = quantum || 1 / 60;
  let acc = Math.min(Math.max(seconds, 0), 30);
  while (acc > 1e-6){ const d = Math.min(q, acc); _t += d; advance(d); acc -= d; }
}

/* 调试/探针用：a=on 走自家 route；b=指定 id 时只让那一个走 */
/* 探针用：切站 / 跪坐 / 坐凳（权重会平滑过渡，不会瞬移）。
   'sit' 与 'kneel' 互斥：切到其中一个就把另一个归零，否则两套腿角会叠加成怪姿势。 */
export function actorPose(id, pose){
  for (const a of ACTORS){
    if (id && a.def.id !== id) continue;
    a.kneelTarget = pose === 'kneel' ? 1 : 0;
    a.sitTarget   = pose === 'sit'   ? 1 : 0;
  }
}

/* 探针用：坐姿/对弈的参数对象（反解它们时要能改一改再看几何，不用改文件重跑）
   ⚠️ 2026-11-09 追加 SIT_ARM：坐姿手位的四个角是**扫出来的**（不是推出来的），
      扫参数必须能在页内改完立刻重测，否则每换一组都要重开浏览器（一次 40s）。 */
export function actorTune(){
  return { SIT, HALL_SIT, HALL_SIT_SCHOLAR, HALL_SIT_GUEST, SWING_SIT, GO_ARM, QIN_HAND, QIN_ARM, SIT_ARM, SEAT, GAIT,
           /* 探针用（2026-12-10）：把某人挪到指定站位（坐姿扫参数时不必重跑整场到访） */
           place: (id, x, z) => { const a = actorRef(id); if (a){ a.pos.x = x; a.pos.z = z; } } };
}

/* 探针用：某个人物的骨骼表与**绑定姿态**（只在页内用 —— 返回的是 THREE 对象，
   跨 evaluate 序列化不了）。抚琴的肩/肘角度是"手落到弦上"反解出来的，
   探针必须在同一个任务里按同一套公式（rest × Euler XYZ）复算，不能只读当前姿势。 */
export function actorRig(id){
  const a = ACTORS.find(x => x.def.id === id);
  return a ? { bones: a.bones, base: a.base, holder: a.holder,
               cup: a.cup, scroll: a.scroll } : null;
}

export function actorWalk(id, on){
  for (const a of ACTORS) if (!id || a.def.id === id) a.walkOff = !on;
}

/* 探针用：迎客序列的现状（S2 验收要断"到站/间距/朝向/作揖同时性/文士没端茶"）。
   与 actorState 分开，是因为导演层只有一组状态，不必塞进每个演员里。 */
export function actorVisit(){
  const one = (id) => {
    const a = actorRef(id);
    if (!a) return null;
    return { id, pos: [+a.pos.x.toFixed(3), +a.y.toFixed(3), +a.pos.z.toFixed(3)],
             yaw: +a.yaw.toFixed(3), arrived: !!a.arrived,
             floorY: a.floorY == null ? null : +a.floorY.toFixed(3),
             scrollW: +(a.scrollW || 0).toFixed(3), sipW: +(a.sipW || 0).toFixed(3),
             sitW: +a.sitW.toFixed(3), offerW: +(a.offerW || 0).toFixed(3),
             moveW: +(a.moveW || 0).toFixed(3),
             ride: !!a.ride, trip: !!a.trip,
             coachW: +(a.coachW || 0).toFixed(3), tieW: +(a.tieW || 0).toFixed(3),
             visible: !!a.holder.visible };
  };
  const V = stableTravel();
  return { phase: VISIT.phase, t: +VISIT.t.toFixed(2), bowW: +VISIT.bowW.toFixed(3),
           mode: VISIT.mode,
           rite: Object.assign({}, VISIT.rite), riteGroom: RITE.g,     // 礼仪三段：本场开关 + 接马子状态
           waveW: +(VISIT.waveW || 0).toFixed(3), hostAtQin: !!VISIT.hostAtQin,
           car: { state: VISCAR.state, s: +VISCAR.s.toFixed(2), leg: VISCAR.leg,
                  odo: +VISCAR.odo.toFixed(3),          // 累计里程：门禁守"跨段连续、无跳变"
                  tieOn: !!VISCAR.tieOn, guestOn: !!VISCAR.guestOn, coachOn: !!VISCAR.coachOn,
                  ready: !!V,
                  pos: V && V.car ? V.car.getWorldPosition(new THREE.Vector3()).toArray().map(n => +n.toFixed(3)) : null },
           host: one(VISIT.hostId), guest: one(VISIT.guestId), coach: one(VISIT.coachId) };
}

export function actorState(){
  return {
    n: ACTORS.length,
    actors: ACTORS.map(a => ({
      id: a.def.id,
      pos: a.holder.position.toArray().map(v => +v.toFixed(3)),
      yaw: +a.holder.rotation.y.toFixed(3),
      bones: Object.keys(a.bones).length,
      mode: !a.def.route || a.walkOff ? 'stand' : (a.waitT > 0 ? 'wait' : 'walk'),
      kneelW: +a.kneelW.toFixed(3),
      sitW: +a.sitW.toFixed(3),
      /* 探针用（2026-10-23 客人走路）：脚下踏面/是否走完，判断"悬空/到站"不必再猜 */
      floorY: a.floorY == null ? null : +a.floorY.toFixed(3),
      arrived: !!a.arrived, target: a.target,
      /* 探针用：对弈块到底跑没跑 —— goId 从 idle 取，placeT 只有进了那块才会动 */
      goId: (a.def.idle && a.def.idle.go) || null,
      placeT: +a.placeT.toFixed(2),
      teaT: +a.teaT.toFixed(2),
      sipW: +a.sipW.toFixed(3),
      brushT: +a.brushT.toFixed(2),
      brushW: +a.brushW.toFixed(3),
      chore: a.chore, hayHeld: !!a.hayHeld,      // 马夫杂役状态机（喂草行程排障用）
      scrollPhase: a.scrollPhase,
      scrollW: +a.scrollW.toFixed(3),
      moveW: +a.moveW.toFixed(3),
      floorY: a.floorY === null ? null : +a.floorY.toFixed(3),
      floorTries: a.floorTries,
      step: +a.step.toFixed(3),
    })),
  };
}
