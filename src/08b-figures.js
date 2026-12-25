// 08b-figures: 人物（2026-10-15 W2 从 08-assemble.js 纯搬家：265-1465 点景人物＋3374-3548 看烟花一家）。
// 2026-12-18 硬化批二十六：共享状态（原 L22–L104：jr/WR 两条布局流、造型/服色注释、FIG_HAIR、FIG_PALETTE）与 figures 数组 + makeScholar（原 L117–L539）整块搬去 08m-figure-makers.js（逐行原文，6 处 export 原样）；
// 本文件 import 后原样转出 jr / WR / figures / FIG_HAIR / FIG_PALETTE / makeScholar（同一绑定，08-assemble / 08l / 16d / main 零改动）；00-config import 去掉不再使用的 mulberry32（TAU 仍供 makeChildScholar / makeSeatedScholar 用）；08b 降至 ≤800 行，债务看板销账。
// 2026-12-18 硬化批二十五：看烟花一家（原 L1298–L1483 共 186 行：FW_AIM / watchYaw / WATCHERS / wrapWatcher / buildWatchers / updateWatchers）整块搬去 08l-figure-watchers.js（逐行原文，两个 export function 原样）；
// 本文件删 ENV import 与 setGoPiecesVisible（二者只被 updateWatchers 用），并为 08l 单向 import 补 export：makeScholar / makeChildScholar / driveWalkers（函数声明加 export 关键字，函数体逐字节未改）；buildWatchers / updateWatchers 改由 08l 导出，08-assemble.js 对应 import 路径同批改一行。
// 2026-12-18 硬化批二十四：人物材质/贴图/躯干小工簇（原 L102–L408 共 307 行）整块搬去 08k-figure-dress.js（9 行声明加 export 关键字）；
// 本文件 import 其中的 10 名接回同一绑定（图元/材质构造处与调用点原文未改），WIND 只在被搬走的 addHemFlutter 里用 ⇒ WIND import 随之删除。
// 2026-12-18 硬化批二十三：末尾的人物动作状态机（原 L15 的 _SIDES + 原 L1788–2005 共 219 行）整块搬去 08j-figure-acts.js；
// 本文件 import { tickFigureAction } 后 export { tickFigureAction } 原样转出（同一绑定），11-loop.js:55 的 import 零改动。
// 逻辑一字不动；铁律 1：jr/WR 两条布局流随代码一起搬进本模块（08 仅留 import { jr } 供补石用），
// 求值期消耗随 buildFigures()/buildWatchers() 在 08 原行号位置调用，顺序逐字一致。
import { THREE } from '../vendor.js';
import { world } from './02-scene.js';
import { mesh } from './03-factory.js';
import { groundHeight } from './05-water.js';
import { TAU, LADY_SCHEDULE } from './00-config.js';
import { WALK_PATH, WALKERS, walkPointAt, WALK_SPEED, WALK_TURN, WALK_STRIDE, WALK_BOB, WALK_SWAY } from './08d-tour.js';
import { PROP_SPOTS, makeWoodBucket, BUCKET_HANDLE_H } from './14-props.js';
import { makeFeedBale } from './15-stable.js';
import { tickFigureAction } from './08j-figure-acts.js';
export { tickFigureAction };
import { figMat, figSilk, addHemFlutter, figSkinMat, figFaceMatA, figFaceMatC, figClothTexture, FIG_EW, FIG_ED, profR } from './08k-figure-dress.js';
import { jr, WR, figures, FIG_HAIR, FIG_PALETTE, makeScholar } from './08m-figure-makers.js';
export { jr, WR, figures, FIG_HAIR, FIG_PALETTE, makeScholar };

/* ⚠️⚠️ 2026-10-04：人物**落脚高度**必须显式给 —— 原来 makeScholar/makeChildScholar
   一律 `root.position.set(x, 0, z)`，而全园地形不是 y=0（草地上是 −0.14~−0.21），
   水榭台基顶面更是 y=0.62 ⇒ 三个人浮在地面上 0.13~0.20m（看着像"飘"），
   品茗那位直接**陷进台基 0.62m**（1.61m 的人只剩 1.0m 露在外面，读作"半截
   身子插在台基里"）。实测（outputs/_diag/fig-foot.mjs 射线）：read gap +0.186、
   child +0.202/+0.131、tea −0.62（相对台基顶面）。
   ⇒ 默认取 `groundHeight(x, z)`（与地面网格**同一个函数**，不会两处漂）；
     站在建筑台基上的那位显式给 y（水榭台基顶面 0.62，见 makeWaterPavilion：
     台基 box 高 0.9 中心 y=0.10 ⇒ 顶 0.55，加 0.12 厚压边石 ⇒ **0.62**）。
   ⚠️ 光改这里不生效：11-loop 的散步段每帧写 `f.position.y`（起伏/清零），
     必须把 `userData.baseY` 一起带过去（那里的注释写了为什么）。 */
const PAV_FLOOR_Y = 0.62;                  // 水榭台基顶面（= 人物脚底应站的高度）
/* 马夫"喂马"动作的**肩枢轴句柄**（2026-10-11）。⚠️ 必须在 D_SCHEDULES 建场循环之前用 `let`
   声明 —— 循环里 makeGroomArm() 会往里写；放晚一行就是 TDZ 启动即炸（同 WALKERS 那条注释）。 */
let GROOM_ARM = null;
let _gfT = 0;
/* buildFigures 由 08-assemble 在原 926 行位置调用（布景之后、koi 之前）：
   D 循环 + 书童循环的求值期 jr 消耗顺序与搬家前逐字一致。 */
export function buildFigures(){
/* 人物日程（第十四轮：用户要求"人物造型和动作跟随时间和天气变化"）——
   · 上午 7:30~12:00  执卷读书（北岸近水，读到兴起背手抬眼观景）
   · 下午 12:00~18:00 端盏品茗、面池赏鱼（水榭临水平台）
   · 晚上 18:00~23:00 沿游廊散步（userData.stroll 让他在 animate 里来回缓行）
   · 天气门禁：刮风下雨下雪（storm/snow/winterrain）不出现 —— 雨天文人躲屋里，合理
   摆位守"留白"律：人物衬水面/游廊梁柱（亮背景），不贴深色石。 */
const D_SCHEDULES = [
  { pose:'read',  skin:'indigo',  x: 1.2, z: -5.05, yaw: 0.42, s: 1.0,   // 先生晨课于远香堂前草坪（前墙 z≈-8.8 以南）；2026-11-04 与 scholar.spot 同步挪出台阶带（7532e53 台阶南扩覆盖了旧位）
    // 第六轮：原 yaw=0 是正面朝池的平板站姿（正对镜头 → 只读到一个色块）；
    // 改为侧身 24°，做"半围"阵型的中心，同时让衣缘/袖形在侧光下读得出来。
    // 坐标与两书童的朝向表达式绑死（童子的 atan2 参数就是按这个点算的），挪位必须同步改。
    h0: 7.5, h1: 12.0,
    stroll: null },
  /* ⚠️ 2026-10-28 老黄（截图红框："低模人物去掉"）：这位程序化"品茗"站像与水榭里
     搬进来的 AI 抚琴人重复了 —— 同一间亭子里一个能看出五官、一个是空脸低模，
     并排站着反而把低模的短板放大了。整位下线（不是藏起来），水榭只留抚琴一人。
     ⚠️ 等量燃烧：makeScholar 每次固定消耗 1 次 jr()（breathPhase），跳过建人必须补回
     那一次，否则其后所有人物与延迟批的抽样整体错位（见循环里的 `void jr()`）。 */
  { pose:'tea',   skin:'moss',    x: 15.3, z: 5.4, y: PAV_FLOOR_Y, yaw: Math.atan2(-15.3, -2.4), s: 1.02,
    h0: 12.0, h1: 18.0,
    skip: true, stroll: null },
  /* ⚠️ 夜步路线的 z 区间原来写 [1.3, −3.8]，而游廊这条腿只到 z=−1.8（折线顶点
     (13.2,−9.6)→(13.2,−1.8)→(24,−1.8)）⇒ 他有 **2.5m 是在池面上走的**。
     实测（outputs/_diag/walk-lane.mjs / fig-foot.mjs / fig-path.mjs）：x=13.4 上
     z∈[−1.2, 1.3] 向下打射线首个命中就是 waterSurface(0.06)，起点 (13.4,1.0) 正好
     压在池子东缘；而近端 z>−3.0 与远端都另有构件（z≈−2.4 处有 1.17m 高的栏/凳）。
     ⇒ 收进廊道取 z∈[−8.8, −3.0]（实测该段 |脚底−铺装| ≤ 0.08）。
     ⚠️ y 显式给 0、不吃默认的 groundHeight：他走的是**廊道铺装**，铺装是平的，
       与地形公式不是一回事（实测该段铺装面 −0.081~+0.069，取 0 比跟地形更准）。 */
  { pose:'observe', skin:'lily',  x: 13.4, z: -4.6, y: 0, yaw: Math.PI * 0.5, s: 1.0,
    h0: 18.0, h1: 23.0,
    stroll: { a: 13.4, b: 13.4, z0: -3.0, z1: -8.8, sp: 0.027 } },   // 沿游廊 z 缓行（0.55 m/s）
  /* ── 巡游观鱼者（2026-10-06 · 老黄反馈 B）────────────────────────────────────
     老黄："**巡游**观鱼的主人身体倾斜也很厉害 ⇒ 收小倾斜，让他沿『草皮 → 池岸 →
     汀步/拱桥 → 回到草皮』走一条闭合路径"。
     ⚠️ 第一版（2026-10-05）是**站着**看鱼的（前俯 0.30rad + 右手前下指水）；现在他要"巡游"
        ⇒ ① 姿态回到 `observe`（负手缓行 —— 走路的人不会一直伸着一只手）；
           ② 前俯 0.30 → **0.05**（2.9°，只是"走路时躯干不竖直"那点量）、低头 0.58 → **0.20**；
           ③ 位置不再写死，改成 **WALK_PATH 的起点**（每个点都是射线实测的地面/桥面高），
              之后由 driveWalkers 沿闭合路径以 0.72 m/s 推进。
     ⚠️ `stroll` **保持 null**（不是漏写）：11-loop 的散步分支一旦接管，它会每帧写
        position.x/z、rotation.y —— 与 driveWalkers 两处互相覆盖；而且 figure-foot-guard
        是拿 `slot.stroll` 的 **z0~z1 直线区间**去扫点的，走矩形区间在他这条闭合路径上
        等于扫到水里/桥栏上（那条判据会报一堆假红）。位置由 driveWalkers 一处负责。
        rotation.x / rotation.z 则仍由 11-loop 写（leanX 0.05 / 0.03），起伏与侧摆走 pivot 层
        —— 两处互不重叠，见下面 WALKERS 一段。 */
  { pose:'observe', skin:'moonwhite',
    x: WALK_PATH.pts[0].x, z: WALK_PATH.pts[0].z, y: WALK_PATH.pts[0].y,
    /* 首帧朝向 = 第一段路的前进方向（`atan2(dx,dz)`，模型正面 = +z）——
       不写 0：写 0 的话第一帧会"面朝 +z"再慢慢转过去（探针/devtools 里能拍到半转身）。 */
    yaw: Math.atan2(WALK_PATH.pts[1].x - WALK_PATH.pts[0].x,
                    WALK_PATH.pts[1].z - WALK_PATH.pts[0].z),
    s: 1.0, leanX: 0.05, headDown: 0.20, walk: true,
    /* 2026-12-01：白天园内巡游已改由 16-actors 的 AI 人物主客承担，程序化低模观鱼者默认收起；
       保留实例与 WALKERS 供 figure-foot-guard 沿 WALK_PATH 量测，jr() 序列一位不变。 */
    h0: 99, h1: 99, hidden: true, stroll: null },
  /* 仕女（2026-10-05 落点 / 2026-10-06 老黄 B 改倾角）：**井边汲水**。
     ⚠️ 落点**读 PROP_SPOTS.ladyWell**（14-props 的表）而不是在这里重写一份坐标：
     那张表同时被 14-props 的 buildProps 用来算辘轳摇柄朝哪一端（"井 / 架子 / 人"三者的
     相对关系只有一处真值）；两处各写一份坐标，坏起来就是"架子对着空地摇"这种只有看图
     才发现的不一致（该表里的注释已经把这条写成了约定）。
     朝向井心；俯身 + 双手前下（SLEEVE.draw）。
     ⚠️ 前俯 0.34 → **0.17**（≈9.7°，落在老黄要的 8~12° 区间）：0.34rad 是"整条上身扑向井口"
       的读数，出图判读成"要投井"，收小一半后才是"俯身汲水"。低头 0.55 → 0.42 与之配套
       （头还得看着井绳，所以收得比躯干少 —— 差 0.25rad ≈ 14°，读作"弓着背、眼睛还在水面"）。 */
  { pose:'draw', skin:'lilac', x: PROP_SPOTS.ladyWell.x, z: PROP_SPOTS.ladyWell.z, y: PROP_SPOTS.ladyWell.y,
    yaw: Math.atan2(PROP_SPOTS.well.x - PROP_SPOTS.ladyWell.x, PROP_SPOTS.well.z - PROP_SPOTS.ladyWell.z),
    s: 0.97, lady: true, leanX: 0.17, headDown: 0.42,
    h0: LADY_SCHEDULE.h0, h1: LADY_SCHEDULE.h1, stroll: null },
  /* 马夫（2026-10-09 · 老黄："再设计一个马夫在帮忙给马喂草料或者帮马匹梳理毛皮"）。
     · 站位：马厩台基上（y = 台基面 **0.14**）—— ⚠️ 这里**不能省 y 让 makeScholar 用
       groundHeight**：台基面比它下面的地形高 0.5m 以上，人会陷进台基里（井边仕女那条同源教训）。
       落点在院心那匹**低头就食**的马（world ≈ (6.9, 31.8)，头朝西）**西侧 1.4m**、
       面朝 +x（yaw = π/2）⇒ 他的右手正对马嘴，读作"递草喂马"。
     · 姿态 **'pointDown'**（只有右臂用 `down` 袖型：手相对肩"前 0.49 / 下 0.19"⇒ 离垂直 ~69°
       = 手真的伸出去；左臂仍是负手）。⚠️ 第一版用 'take'（手相对肩只前 0.098 ⇒ 落在身侧），
       出图判读是"**背手站着**，不像喂马" —— 这正是项目里"看肩→手的方向、别看手的绝对位置"
       那条老教训（观鱼人/仕女都踩过）。
     · 位置/高度**不在这里定**：马厩在延迟批里建，而这里是模块求值期 ⇒ 先给一个粗坐标，
       由马厩那边的 deferBootFirst 用 `userData.stable.groom` **回填**（见那一段的注释）。 */
  { pose:'pointDown', skin:'russet', x: 40, z: -8, y: 0,
    yaw: Math.PI / 2, s: 0.96, leanX: 0.10, headDown: 0.34,
    h0: 7.5, h1: 18.0, stroll: null, feed: true },
];
D_SCHEDULES.forEach((d, i)=>{
  /* 下线的人物（skip）不建人，但必须**等量燃烧**那一份 jr()：
     makeScholar 内部固定消耗 1 次（breathPhase），跳过时不补就会让后面所有人的
     breathPhase 与延迟批的抽样整体前移（铁律 1：等量且同序）。 */
  if (d.skip){ void jr(); return; }
  const fg = makeScholar({ x: d.x, z: d.z, y: d.y, yaw: d.yaw, s: d.s, pose: d.pose, skin: d.skin,
                           lady: d.lady, leanX: d.leanX, headDown: d.headDown });
  fg.userData.slot = { h0: d.h0, h1: d.h1, stroll: d.stroll };
  fg.userData.skin = d.skin;                 // 供 probe/figure-audit.mjs 读角色服色做门禁
  fg.userData.poseName = d.pose;
  if (d.hidden){ fg.visible = false; fg.userData.replacedByGLB = true; }
  world.add(fg);
  if (d.walk) attachWalker(fg);              // 巡游观鱼者：沿 WALK_PATH 走（见下面 driveWalkers）
  if (d.lady) attachWoodBucket(fg);          // 井边仕女：右手提一只木桶（老黄 A4）
  if (d.feed){ fg.userData.isGroom = true; attachFeedBale(fg); makeGroomArm(fg); }   // 马夫：右手一捆草料 + 肩枢轴
});
/* 书童循环（原 1238-1246 行）：与 D 循环同一次 buildFigures 调用内、紧随其后 —— jr 顺序不变。 */
[{ x: 0.62, z: -5.10, yaw: 0.33 * Math.atan2( 0.58, -0.60), s: 0.90, skin:'celadon' },
 { x: 1.80, z: -5.25, yaw: 0.33 * Math.atan2(-0.60, -0.45), s: 0.78, skin:'ochre' }]
  .forEach((c)=>{
    const ch = makeChildScholar(c);
    ch.userData.slot = { h0: D_SCHEDULES[0].h0, h1: D_SCHEDULES[0].h1, stroll: null };
    ch.userData.skin = c.skin;
    ch.userData.poseName = 'child';
    world.add(ch);
  });
}  // buildFigures

/* ══ 巡游观鱼者的行走驱动（2026-10-06 · 老黄反馈 B）· 函数部分 ══════════════════
   ⚠️ 常量与 WALKERS 的**声明**在文件上方紧挨着 WALK_PATH（那边解释了全部数值与理由）：
   D_SCHEDULES 的建场循环会调 attachWalker() 往 WALKERS 里登记，而 `const` 在声明之前是
   TDZ —— 声明放晚一行就是 "Cannot access 'WALKERS' before initialization"，启动即炸。
   函数声明是提升的，所以这几个函数可以留在人物段里（离调用点近，读起来顺）。 */
/* 插一层 pivot（root → pivot → 人体几何）。搬迁用 while 而不是 forEach：
   three 的 add() 会把节点从原父级摘掉，边遍历边改数组会漏节点（wrapWatcher 同款）。 */
function attachWalker(root){
  const pivot = new THREE.Group();
  pivot.name = 'walkerPivot';
  while (root.children.length) pivot.add(root.children[0]);
  root.add(pivot);
  root.userData.walk = {
    s: 0,                                  // 沿闭合路径的弧长（m）
    cur: { i: 0 }, curA: { i: 0 },         // walkPointAt 的游标（避免每帧从 0 线性找）
    step: 0,                               // 步相（rad，按走过的距离推进）
    pivot,
  };
  WALKERS.push(root);
  return root;
}
/* 沿弧长推进（s 是"园中时间"的函数，闭合 ⇒ 走满一圈回到起点，不是原地掉头）。
   ⚠️ 取点必须在 [0, len) 内：walkPointAt 在 s ≥ len 时会拿最后一段**外推**（不是绕回），
   所以先在 driveWalkers 里把 s 绕回来。 */
function walkAt(s, cursor){
  const L = WALK_PATH.len;
  return walkPointAt(s >= L ? s - L : s, cursor);
}
export function driveWalkers(dt){
  for (const f of WALKERS){
    if (!f.visible) continue;
    const w = f.userData.walk;
    w.s += WALK_SPEED * dt;
    if (w.s >= WALK_PATH.len) w.s -= WALK_PATH.len;
    const p = walkAt(w.s, w.cur);
    /* 朝向 = 前方 0.25m 的差分方向（比取切线省一次"上一段/下一段"的分支，
       而且闭合处不必处理负下标）。模型正面 = +z ⇒ `atan2(dx, dz)`。 */
    const q = walkAt(w.s + 0.25, w.curA);
    const dx = q.x - p.x, dz = q.z - p.z;
    if (Math.hypot(dx, dz) > 1e-4){
      const want = Math.atan2(dx, dz);
      /* 归一到 (−π, π]：不归一的话绕圈经过 ±π 时会"抽一下"（走最短弧要求差值连续） */
      const d = Math.atan2(Math.sin(want - f.rotation.y), Math.cos(want - f.rotation.y));
      f.rotation.y += d * Math.min(1, dt * WALK_TURN);
    }
    f.position.x = p.x; f.position.z = p.z;
    /* baseY = 脚下那个面（建场期逐点**射线实测**的高，见 WALK_PATH 的注释）：
       figures 循环每帧 `f.position.y = f.userData.baseY`，所以只要这里对，人就不会
       悬空/陷地（桥面 1.302、山脊 1.4、草地 −0.2 都在 p.y 里）。 */
    f.userData.baseY = p.y;
    f.position.y = p.y;                 // 立刻写一次：本帧 figures 循环要写同一个值（幂等）
    w.step += WALK_SPEED * dt / WALK_STRIDE * Math.PI;
    w.pivot.position.y = Math.abs(Math.sin(w.step)) * WALK_BOB;     // 迈步起伏
    w.pivot.rotation.z = Math.sin(w.step) * WALK_SWAY;              // 左右轻摆
  }
}

/* ══ 井边仕女手上的木桶（2026-10-06 · 老黄 A4）══════════════════════════════════
   与地上那只（14-props 的 PROP_SPOTS.wellBucket）**同款同尺寸**：makeWoodBucket()。
   ⚠️ 挂点**实测**，不手填：手位由「SLEEVE.draw 的点列 × 躯干层 g 的椭圆截面缩放」两处
   共同决定 —— 手算等于把两处真值抄一遍，改任一处（比如再收一次肩宽）就静默错位。
   所以取右手拢手球的**世界坐标**，再用 `root.worldToLocal` 转回 root 局部坐标；
   桶的原点在**桶底中心、桶口朝 +Y** ⇒ `y = 手.y − BUCKET_HANDLE_H` 时提梁顶正好落在手心里。
   ⚠️ "右手" = 局部 **−x** 侧：模型正面约定为 +z，right = forward × up = (0,0,1)×(0,1,0) = (−1,0,0)。
      两只拢手球同名（`scholarClump`），所以按 x 符号挑 —— 这也是"实测"的一部分。
   ⚠️ 桶挂 **root**（不挂躯干层 g）：g 上有 (1.15×0.90, 1, 0.82×0.90) 的椭圆缩放，
      挂上去桶会被压扁成一个歪的铁丝圈。
   ⚠️ 桶的全部网格必须 `noMerge`：mergeStatics 会把它们并进 MAT.wood/woodDark 的静态大网、
      世界矩阵被烘死 ⇒ **人走了桶留在原地**（竹帘条、看烟花一家都踩过同一类坑）。
      代价：5 个 draw call（桶身/底/两道箍/提梁各一个网格）—— 要能跟着人动就得付。
   ⚠️ 桶的尺度：BUCKET_R 0.095 / BUCKET_H 0.20（可提的实物尺度）。挂完桶底在
      她脚面上方约 0.68m（手 y ≈ 0.975 − 提梁 0.293），是"垂手提桶"的高度，不蹭地。 */
/* 马夫手里的草料捆（2026-10-09 · 马厩）—— 与 attachWoodBucket **同一套挂法**：
   取拢手球的**世界坐标**再转回 root 局部（刚 world.add 完、matrixWorld 由
   getWorldPosition 现刷，不会是上一帧残值）。
   ⚠️⚠️ **挂哪只手要跟着姿态走**（本轮踩到）：`makeScholar` 的袖型是按 `side` 分侧的 ——
      `pointDown` 只让 **side > 0（局部 +x）**那条胳膊前伸，另一条仍是 'back'（负手在身后）。
      `attachWoodBucket` 用的是 `x < 0`，那是为仕女的 'draw'（**两臂都前伸**）写的；马夫直接
      照抄就把草料捆挂到了**背在身后的那只手**上 —— 出图判读原话："草料插在人物背后，
      伸出去的手是空的"，喂马的动作直接散架。这里按 `x > 0` 取前伸的那只手。
   ⚠️ 与木桶同一条硬约束：草料捆的全部网格 `noMerge` —— mergeStatics 会把它们并进
      MAT.straw 的静态大网、世界矩阵烘死 ⇒ 人一动草料就留在原地。 */
/* ── 马夫"递草料"的动作装置（2026-10-11 · 老黄："人喂马"）────────────────────────
   人物是程序化几何：袖管是一根 TubeGeometry、肘/手/拢手球是球 —— 都没有骨头。
   要让"喂马"读得出来，不必做骨骼：只要让**前伸那条胳膊整体绕肩**小幅前后摆
   （≈±6°、周期 ~7s）⇒ 手里那捆草跟着起伏，"递出去—收回来"就成立。
   做法：把 +x 侧那条胳膊的构件收进一个**肩枢轴组**（组放在肩点），每帧只转这一个组。
   ⚠️ 三条：
     ① **只对马夫这么做**（不动 makeScholar 的通用结构 ⇒ 别的角色零影响）；
     ② 袖管是"**顶点在几何里**、mesh.position 是 (0,0,0)" ⇒ 进组前必须先按肩点**平移几何**，
        否则整条袖子会跳走（第一版就会踩这个）；
     ③ 草料捆原来挂在人物 root 上（attachFeedBale 用世界坐标反算的局部位置）⇒ 也得挪进这个组，
        否则"手动草不动"（与 attachWoodBucket 那条"人一动草料留在原地"同源）。 */
export function makeGroomArm(root){
  const SH = new THREE.Vector3(0.180, 1.150, 0.030);      // 肩 = SLEEVE.down 的第 0 点（+x 侧）
  const arm = new THREE.Group();
  arm.position.copy(SH);
  root.add(arm);
  const moved = [];
  root.traverse(o => {
    if (!o.isMesh) return;
    if (o.name === 'scholarSleeve'){
      o.geometry.computeBoundingBox();
      const bb = o.geometry.boundingBox;
      if ((bb.min.x + bb.max.x) / 2 > 0.02){              // +x 侧那条（另一条是负手）
        const g2 = o.geometry.clone();
        g2.translate(-SH.x, -SH.y, -SH.z);                // ⚠️ 顶点在几何里 ⇒ 平移几何
        o.geometry = g2;
        o.position.set(0, 0, 0);
        moved.push(o);
      }
    } else if ((o.name === 'scholarElbow' || o.name === 'scholarClump' || o.name === 'scholarHand' || o.name === 'scholarThumb')
               && o.position.x > 0.02){
      o.position.sub(SH);
      moved.push(o);
    }
  });
  for (const o of moved) arm.add(o);
  const bale = root.getObjectByName('propFeedBaleHand');
  if (bale){ bale.position.sub(SH); arm.add(bale); }
  root.userData.groomArm = arm;
  GROOM_ARM = arm;
  return arm;
}
/* 每帧推"递草"的摆幅。时钟自己按 dt 累加（帧率无关），角度连续（慢正弦）—— 不用高频正弦直接
   打姿态（2026-10-05 鹦鹉"抽搐"那条教训）。 */
export function tickGroomFeed(dt){
  if (!GROOM_ARM) return;
  _gfT += Math.min(Math.max(dt, 0), 0.1);
  /* ⚠️ 2026-10-11 加大幅度（老黄："马夫看不出来喂马的动作"）：原来 ±6°、周期 7s ——
     马厩机位在 15~25m 外，±6° 让手里那捆草移动不到 0.07m（≈4px），等于看不出在动。
     现在 ±12.6°、周期 ~12.6s（更慢、更"人在递草"而不是机械臂），左右也放大到 ±4.6°。 */
  GROOM_ARM.rotation.x = 0.22 * Math.sin(_gfT * 0.5);           // 前后：递出去 / 收回来
  GROOM_ARM.rotation.z = 0.08 * Math.sin(_gfT * 0.6 + 1.1);     // 一点点左右，别像机械臂
}
export function groomFeedState(){
  return GROOM_ARM ? { ok: true, t: +_gfT.toFixed(2),
    rotX: +GROOM_ARM.rotation.x.toFixed(4), rotZ: +GROOM_ARM.rotation.z.toFixed(4),
    children: GROOM_ARM.children.map(c => c.name || c.type) } : { ok: false };
}

function attachFeedBale(root){
  /* ⚠️⚠️ 2026-10-20 修手型（老黄 09:06："手里拿的草料手型也不对"）：挂点从深色袖口球
     （scholarClump）改到**肤色手球（scholarHand）**。旧版捆的握点原点落在袖口黑球心，
     肤色手球却按袖型再往前探 5.5cm ⇒ 出图读作"黑球上插一把草 + 旁边飘一颗肤色小球"，
     拳头和草是脱开的两件东西。新版：握点原点落在肤色拳心 ⇒ "袖→腕→拳→草"四段连读，
     袖口黑球退回它该当的角色（袖口收束）。 */
  let fist = null, cuff = null;
  root.traverse(o => {
    if (!o.isMesh) return;
    if (o.name === 'scholarHand'  && o.position.x > 0) fist = o;   // +x 侧 = 'pointDown' 前伸那条
    if (o.name === 'scholarClump' && o.position.x > 0) cuff = o;
  });
  const hand = fist || cuff;               // 兜底：万一某姿态没建手球，仍挂袖口不空手
  if (!hand){
    console.warn('[马夫] 找不到前伸手（scholarHand/scholarClump），草料捆未挂');
    return null;
  }
  if (fist){
    /* 拳头读法：旧手球 0.040 压扁片（1.05/0.72/1.05 ⇒ 4.2×2.9×4.2cm）比捆腰
       （束带半径 ~0.05）还小一圈，攥不住。抬成 ~5×4.2×5cm 的圆拳裹住捆腰。 */
    fist.scale.set(1.02, 0.88, 1.10);
  }
  const local = root.worldToLocal(hand.getWorldPosition(new THREE.Vector3()));
    /* 拇指（2026-10-21 黄框：拳头是颗光球 ⇒ "手型不对"。加一颗拇指 belly
       贴在拳侧 ⇒ 剪影从"球"变成"攥"；随拳头一起进肩枢轴组不掉队）。 */
    const thumb = mesh(new THREE.SphereGeometry(0.020, 8, 6), figSkinMat, { name:'scholarThumb' });
    thumb.position.copy(local).add(new THREE.Vector3(0.030, -0.005, 0.028));
    thumb.scale.set(0.9, 0.9, 1.4);
    thumb.traverse(o => { if (o.isMesh) o.userData.noMerge = true; });
    root.add(thumb);
  const b = makeFeedBale();
  b.name = 'propFeedBaleHand';
  b.traverse(o => { if (o.isMesh) o.userData.noMerge = true; });
  /* 捆的原点 = **握点**（草茎从原点上下各露一截：上 0.13 / 下 0.12，像倒提一把草）
     ⇒ 原点落在手心里，手就是**握住草捆上端**。⚠️ 2026-10-16 之前原点在捆腰、捆腰又压在
     手心里 ⇒ 手从草中间穿出来，正是老黄说的"手夹在竹棍里面"。 */
  b.position.copy(local);
  /* ⚠️ 2026-10-11 改姿（老黄："马夫看不出来喂马的动作"）：绕 X 转 ~36°，草茎长轴从竖直
     倒向**前下方**（朝马嘴那侧）—— 递草的手势。2026-10-16 随新几何从 0.95 收到 0.62：
     新捆的原点在握点、草茎本来就从 ±y 张开，再转 54° 会翘成"举着扫帚"。 */
  b.rotation.set(0.62, 0.30, 0.14);
  root.add(b);
  return b;
}
function attachWoodBucket(root){
  let hand = null;
  root.traverse(o => {
    if (hand || !o.isMesh || o.name !== 'scholarClump') return;
    if (o.position.x < 0) hand = o;
  });
  if (!hand){
    console.warn('[井边仕女] 找不到右手拢手球（scholarClump），木桶未挂');
    return null;
  }
  /* getWorldPosition 会沿父链把 matrixWorld 刷到最新（刚 world.add 完还没渲染过），
     所以下面这次 worldToLocal 用的是**真实**的世界矩阵，不是上一帧的残值。 */
  const local = root.worldToLocal(hand.getWorldPosition(new THREE.Vector3()));
    /* 拇指（2026-10-21 黄框：拳头是颗光球 ⇒ "手型不对"。加一颗拇指 belly
       贴在拳侧 ⇒ 剪影从"球"变成"攥"；随拳头一起进肩枢轴组不掉队）。 */
    const thumb = mesh(new THREE.SphereGeometry(0.020, 8, 6), figSkinMat, { name:'scholarThumb' });
    thumb.position.copy(local).add(new THREE.Vector3(0.030, -0.005, 0.028));
    thumb.scale.set(0.9, 0.9, 1.4);
    thumb.traverse(o => { if (o.isMesh) o.userData.noMerge = true; });
    root.add(thumb);
  const b = makeWoodBucket();
  b.name = 'propWellBucketHand';
  /* 提梁顶 = 桶原点 + BUCKET_HANDLE_H ⇒ 让提梁顶落在手心里就是这一行（桶原点在桶底中心） */
  const bucketY = local.y - BUCKET_HANDLE_H;
  b.position.set(local.x, bucketY, local.z);
  b.traverse(o => { if (o.isMesh) o.userData.noMerge = true; });
  root.add(b);
  /* 手位留给探针/门禁复核（"桶真的挂在手上"是一条可判定的断言，不该只靠看图）。 */
  root.userData.bucketHand = { hand: [+local.x.toFixed(4), +local.y.toFixed(4), +local.z.toFixed(4)],
                               bucketY: +bucketY.toFixed(4),
                               handleTop: +(bucketY + BUCKET_HANDLE_H).toFixed(4) };
  return b;
}

/* 私塾孩童（第十六轮：用户要求"2 孩童 + 1 教书先生"场景）。
   makeChildScholar 是先生剪影的子集 —— 矮约 0.72 倍、头更大（孩童头身比 ~3.5:1）、
   袍身更短圆、无簪、无负手垂布，只剩简单垂袖。陪先生晨课，面向先生。
   ⚠️ 2026-10-05 加 `arms`（'down' 垂袖 | 'up' 举袖欢呼，给"看烟花的孩子"用）：
      只换**同一条 tube 的点列**，几何管线（CatmullRomCurve3 + TubeGeometry + 同一材质）逐字不动，
      不新写一套手臂几何。 */
export function makeChildScholar({ x = 0, z = 0, y, yaw = 0, s = 1, skin = 'moss', arms = 'down' } = {}){
  const root = new THREE.Group();
  root.position.set(x, y === undefined ? groundHeight(x, z) : y, z);
  root.userData.baseY = root.position.y;     // 同 makeScholar：站立分支靠它贴地
  root.rotation.y = yaw;
  root.scale.setScalar(s);
  const g = new THREE.Group();                // 躯干层：椭圆截面（同成人，头不参与）
  g.scale.set(FIG_EW, 1, FIG_ED);
  root.add(g);
  const P = FIG_PALETTE[skin] || FIG_PALETTE.moss;
  const ink  = figSilk(P.robe, 0.92);          // 童袍主色
  const hair = figMat(FIG_HAIR, 0.90);
  /* 半写实（2026-10-06）：同站姿 —— 袍/腰/缘挂织纹（白底乘色，color 不动）；头用孩童脸。
     原先 cSash/cHem/交领各自内联 figMat（同色重复建材质），顺手各收成一个共享实例再挂 map。 */
  ink.map = figClothTexture('robe');  ink.needsUpdate = true;
  const cTrimMat = figSilk(P.trim, 0.85, { sheen: 0.6 });
  cTrimMat.map = figClothTexture('trim');  cTrimMat.needsUpdate = true;
  const cSashMat = figSilk(P.sash, 0.88, { gold: true, sheen: 1.0 });
  cSashMat.map = figClothTexture('sash');  cSashMat.needsUpdate = true;
  // 童袍：矮圆，微 A 形
  const prof = [
    new THREE.Vector2(0.001, 0),
    new THREE.Vector2(0.132, 0.01),
    new THREE.Vector2(0.152, 0.12),
    new THREE.Vector2(0.130, 0.42),
    new THREE.Vector2(0.118, 0.62),
    new THREE.Vector2(0.112, 0.80),
    new THREE.Vector2(0.090, 0.88),
    new THREE.Vector2(0.040, 0.94),
    new THREE.Vector2(0.001, 0.96),
  ];
  const robe = mesh(new THREE.LatheGeometry(prof, 14), ink, { name:'childRobe' });
  addHemFlutter(robe, 0.42);              // polish7：童子袍摆随风
  g.add(robe);
  // 童腰带（同成人：一道横带 = 最省成本的"衣服感"）；半径按 y=0.60 处袍半径 0.118 外放 8mm
  const cSash = mesh(new THREE.CylinderGeometry(0.124, 0.128, 0.05, 12, 1, true), cSashMat, { name:'childSash' });
  cSash.position.y = 0.60;
  g.add(cSash);
  // 童下摆衣缘（同先生：给"花瓶轮廓"一条终止线）
  const cHem = mesh(new THREE.CylinderGeometry(0.152, 0.143, 0.05, 14, 1, true), cTrimMat, { name:'childHem' });
  cHem.position.y = 0.055;
  g.add(cHem);
  // 简单垂袖（孩童的袖子贴垂，不拢后）；arms:'up' = 举袖欢呼（两条胳膊举到头顶两侧成 V 形）
  /* 举袖的点列：肩 (0.115, 0.80) → 肘外张 (0.200, 0.92) → 手 (0.215, 1.12)。
     手高 1.12 而头心 1.02 + 头半径 0.075 ⇒ 手在**头顶之上**、横向 0.215*FIG_EW=0.25 之外
     （头半径 0.086）：两条胳膊在剪影上分得开，不会与头糊成一团。 */
  const CHILD_SLEEVE = arms === 'up'
    ? [[0.115, 0.80, 0.020], [0.200, 0.920, 0.045], [0.215, 1.120, 0.000]]
    : [[0.115, 0.80, 0.020], [0.105, 0.550, 0.000], [0.080, 0.340, -0.020]];
  for (const side of [-1, 1]){
    const sl = new THREE.CatmullRomCurve3(CHILD_SLEEVE.map(([ax, ay, az]) => new THREE.Vector3(side * ax, ay, az)));
    g.add(mesh(new THREE.TubeGeometry(sl, 5, 0.042, 5, false), ink, { name:'childSleeve' }));
    /* 手（肤色，2026-10-06 半写实）：同站姿手法 —— 自袖末点沿末段方向探出 ~4cm。
       举袖欢呼（arms:'up'）的手从袖口上探，读作"举着的手掌"。 */
    const hd = new THREE.Vector3(side * (CHILD_SLEEVE[2][0] - CHILD_SLEEVE[1][0]),
                                 CHILD_SLEEVE[2][1] - CHILD_SLEEVE[1][1],
                                 CHILD_SLEEVE[2][2] - CHILD_SLEEVE[1][2]).normalize();
    const hand = mesh(new THREE.SphereGeometry(0.030, 8, 6), figSkinMat, { name:'childHand' });
    hand.position.set(side * CHILD_SLEEVE[2][0], CHILD_SLEEVE[2][1], CHILD_SLEEVE[2][2]).addScaledVector(hd, 0.042);
    hand.scale.set(1.1, 0.75, 1.1);
    g.add(hand);
  }
  /* 童交领（第六轮）：与先生同款构件 —— 童装也是交领，缺了同框会看出"两种衣服" */
  for (const side of [-1, 1]){
    const pts = [[0.030, 0.900], [0.020, 0.800], [0.004, 0.700], [-0.016, 0.660]];
    const lapel = new THREE.CatmullRomCurve3(pts.map(([ax, y]) => {
      const x = side * ax, r = profR(prof, y) + 0.010;
      return new THREE.Vector3(x, y, Math.sqrt(Math.max(r * r - x * x, 0.0004)));
    }));
    g.add(mesh(new THREE.TubeGeometry(lapel, 10, 0.013, 5, false), cTrimMat, { name:'childLapel' }));
  }
  // 大头 + 双总角（孩童发髻：两小揪，不是成人单髻）
  const headG = new THREE.Group();
  headG.position.set(0, 1.02, 0.02);
  headG.rotation.x = 0.10;
  /* 头球用孩童脸贴图（2026-10-06 半写实）：眼睛更大更圆、腮红更浓。
     孩子袍口收在 0.96、头下缘 0.945 —— 头和袍本身重叠，没有露颈的缝，不加颈。
     分段 12×10 → 14×12（同站姿的理由：脸窗要够细）。 */
  headG.add(mesh(new THREE.SphereGeometry(0.070, 14, 12), figFaceMatC, { name:'childHead' }));
  /* 鼻梁（2026-10-21 绿框：鼻子只画在贴图上、几何是纯球 ⇒ 侧面没有鼻子=面具感）。
     小小一颗肤色 bump 压在画上去的鼻梁处（眼下脸面上），正面几乎看不见、
     侧面给出鼻梁剪影。r=16mm、仅凸出脸面 ~6mm（别做成鹰钩鼻）。 */
  const nose = mesh(new THREE.SphereGeometry(0.014, 10, 8), figSkinMat, { name:'childNose' });
  nose.scale.set(0.72, 1.05, 0.85); nose.position.set(0, -0.011, 0.063); headG.add(nose);
  /* 小孩同补下颌（与大人同一手法，按比例缩小：大人 0.062 → 小孩 0.054），
     否则一家同框，大人有下巴、小孩还是球插杆。 */
  const childJaw = mesh(new THREE.SphereGeometry(0.054, 12, 10), figSkinMat, { name:'childJaw' });
  childJaw.scale.set(0.80, 0.78, 0.92);
  childJaw.position.set(0, -0.037, 0.021);
  headG.add(childJaw);
  for (const side of [-1, 1]){
    /* 双总角（第六轮）：原 r=0.026 / ±0.030 / y=0.085 —— 剪影上是两个**带 V 形缺口的小圆包**，
       在 2.5m 视距（样张 10a）直接读成"耳朵"。修法：加大到 0.030、上移、向中线靠拢到 ±0.024，
       两球产生约 1.2cm 交叠 → 合成"头顶一团发"而不是两侧两只耳；
       同时保证内缘嵌进头球 2cm（不悬空）、离顶只凸出 3.9cm（不变成天线）。 */
    const top = mesh(new THREE.SphereGeometry(0.030, 8, 7), hair, { name:'childTopKnot' });
    /* 2026-10-20：压扁 0.78 + 沉 8mm + 后移 10mm —— 原来两个**圆球**直立在头顶上，
       近景读作"米老鼠耳朵"；压扁后是贴在头顶的一团发（与大人的单髻同一读法）。 */
    top.position.set(side * 0.022, 0.068, -0.016);
    top.scale.set(1, 0.78, 1);
    headG.add(top);
  }
  root.add(headG);            // ⚠️ 头挂 root（不挂 g）：不参与躯干椭圆缩放
  /* 动作层（2026-10-21）：孩童的蹦跳要一层 pivot。⚠️ 必须**新加一层空组**、把 g 与头搬进去，
     不能直接写 root.position.y —— 11-loop 的人物循环每帧都在写 `f.position.y = baseY`，
     两处抢同一个量，谁后跑谁赢（改完看不见效果、也不报错，是本项目反复栽的坑）。
     枢轴放在 y=0（脚底），所以缩放/位移都以地面为基准：落地时压扁而**不是往下沉**。 */
  const hop = new THREE.Group();
  hop.name = 'figHop';
  root.add(hop);
  hop.add(g); hop.add(headG);               // 两者 position 不变（枢轴就在原点）
  root.userData.hop = hop;
  root.userData.head = headG;
  root.userData.headBase = headG.rotation.x;
  root.userData.breathPhase = jr() * TAU;   // 同先生：必须挂 root（figures 存的是 root）
  root.userData.robe = robe;
  root.traverse(o => { if (o.isMesh) o.userData.noMerge = true; });
  figures.push(root);
  return root;
}
/* 两书童（第六轮 · 老黄选 B：改成"半围"阵型）。
   先生居中偏后侧身，两童在前左右各约 0.8m 处、身体**向内转 1/3 朝先生**。
   ⚠️ 内转比例是看图调出来的：首版转 55%（≈74°）→ 两人成了**纯侧影**，只剩一片薄色条，
   既丢了交领/腰带，"半围"也读成一个横排；转 1/3（≈43°）才是 3/4 侧身 ——
   交领、腰带、内向的肩线同时在，三个朝向各不相同才像"一群人"。
   ⚠️ 旧摆位的 yaw 把 atan2 的 x 写反了（`atan2(-0.6,-1.0)` 指向的是先生的**镜像方向**），
   实际两童是**背对先生**的，与注释"面朝先生"正好相反 —— 这种错不报错、不崩，只能看图发现。
   同样 7.5~12 时段出现、暴雨/风雪隐藏 —— 复用 D_SCHEDULES[0] 的 slot。 */
/* 书童构建已并入 buildFigures（见上）：此处只留位，不重复建场。 */
/* ══ 坐姿人物（2026-10-05 · 计划书 §6「人」批第一件，与 14-props 的 #1 石桌石凳棋盘配套）══
   ⚠️ 为什么不复用 makeScholar：站姿的袍身是一根**落地回转体**（y 0→1.31），而坐下的
   三处都不在这根回转体上 —— ① 腰从 0.82 降到 0.51、② 大腿**水平前伸**、③ 小腿在膝前
   垂直落下。硬套站姿得到的不是"矮一点的站姿"，而是"半截插进地里的立人"。
   ⇒ 坐姿由四段拼：躯干裙（lathe，腰以下略收 → 悬在凳腰之上）+ 大腿团（水平 tube）
     + 膝前垂布（tube，落到地面）+ 上身（腰以上与站姿同形）+ 头（与站姿同一套构件尺寸）。
   ⚠️ 与站姿**必须逐字对齐的两个比例**（否则两种姿势同框一眼看出"不是一套做的"）：
     躯干长（腰→肩）0.370、头心在颈顶上方 0.135 —— 与 makeScholar 的 prof 同源。
   ⚠️ SEAT_H 与 14-props 石凳坐面（stoolProf 顶面 0.452）是**同一个数**：改石凳要同步。
   ⚠️ 裙底**不收到底**（0.392）而是悬在凳腰之上：收到底会把整张鼓凳吞掉，
     读成"坐在一个圆锥里"；留出凳子下半截，"坐在鼓凳上"才成立。 */
const SEAT_H = 0.452;        // 石凳坐面高（= 14-props stoolProf 顶面）
const SEAT_SUP = 0.058;      // 坐骨压在坐面之上的量（屁股不该浮在凳面上）
function buildSeatedSleeves(g, pose, ink, inkLight){
  /* 双袖：坐姿的手位与**道具高度绑死**（同站姿"姿态决定手在哪里"这条纪律）——
     · 'go'  对弈：右手落到**桌面**上（桌面 y 0.72 / 盘面 0.763，见 14-props 石桌），
                 左手搭在自己的大腿上（大腿顶面 0.574）
     · 'qin' 抚琴：双手落到琴弦上方（弦高 0.7905，见 14-props makeQinSet；桌面已抬到 0.72）
     ⚠️ 末点 z 会再乘 FIG_ED(0.82)：0.548 → 实际前伸 0.449。
        凳心离桌心 1.02、桌面半径 0.62 ⇒ 手落在离桌心 0.57（= 桌面边缘内侧 5cm）。
        **这是这套几何的极限**：再往里就要么脱凳、要么手臂长过身体。真实的"落子在盘上"
        在这张 1.24m 石桌上够不到（盘心离凳心 1.10m，人的前伸只有 ~0.70）——
        所以取"手撑在棋盘这一侧的桌沿"，而不是硬把手拉长到 1.1m。
     ⚠️ y 必须**单调下降**（0.862→0.800→0.782→0.774）：第一版中段反翘 0.034 ⇒ 肘部
        折出一个 V 形拐点，近景里读成"胳膊断了"（出图复核后改直）。 */
  const SLEEVE = {
    /* ⚠️ 点列一律给**正 x**，左右由 side 镜像（与站姿同一套约定）。
       第一版把 R/L 两臂各自带符号写死、外面又乘了一次 side ⇒ 左臂被翻到右边，
       两条胳膊叠在一处、左边完全空着（只有近景出图才看得出来）—— 这类"镜像乘两次"
       不报错、不影响任何数值判据，只让画面少一条胳膊。 */
    go: {
      reach: [[0.180, 0.862, 0.028], [0.272, 0.800, 0.180], [0.230, 0.782, 0.368], [0.176, 0.774, 0.548]],
      /* ⚠️ 末点 y 0.566 → **0.616**（2026-10-05）：手是"搭在腿上"的，而大腿（半径 0.128、
         中心线 0.470→0.446）在 z 0.30 处的**顶面只有 0.574** —— 0.566 的手心落在大腿
         **里面**，近景里读成"前臂插进大腿、只剩一截袖口环悬在膝上"。改到 0.616
         （= 腿面 + 掌高），手才真正压在腿上。同一次复核把肘点也从 0.726/0.088 收进来
         （旧值让前臂斜着穿过袍身）。 */
      rest:  [[0.180, 0.862, 0.028], [0.268, 0.720, 0.070], [0.172, 0.652, 0.150], [0.088, 0.600, 0.252]],
    },
    /* ⚠️ 末点 y 0.800 → **0.826**（2026-10-05）：琴身顶面 0.748+0.0275、七弦 0.7905，
       手心 0.800 ⇒ 掌底 0.760 **正好穿在弦和琴面里**。抬到 0.826 后掌底 0.786，
       压在弦上（差 1.5cm），才是"手悬在弦上"。 */
    qin: [[0.180, 0.862, 0.028], [0.268, 0.828, 0.170], [0.216, 0.820, 0.360], [0.150, 0.826, 0.525]],
  };
  for (const side of [-1, 1]){
    const A = pose === 'go' ? (side > 0 ? SLEEVE.go.reach : SLEEVE.go.rest) : SLEEVE.qin;
    const V = ([ax, ay, az]) => new THREE.Vector3(side * ax, ay, az);
    /* 袖：⚠️ 必须拆成**上臂（宽）/ 前臂（窄）**两段。单段 TubeGeometry 的半径是**常数**，
       整条胳膊从肩到腕一样粗（0.065），而真手只有 0.05 ⇒ 手**怎么摆都露不出来**，
       远端永远只能读到管口的平截面 —— 用户那张顶视图里的"紫色平口圆管"就是它。
       直裰的宽袖本来就是"肩肘宽、腕口收"，拆段既合物理，也让"腕 → 掌"读得出来。
       两段在肘球里搭接：缝落在球内，外面看到的是一段圆肘。*/
    const UPPER = 0.068, FORE = 0.046;
    g.add(mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(A.slice(0, 2).map(V)), 6, UPPER, 7, false),
      ink, { name:'seatSleeveUpper' }));
    g.add(mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(A.slice(1).map(V)), 9, FORE, 7, false),
      ink, { name:'seatForearm' }));
    const elbow = mesh(new THREE.SphereGeometry(0.070, 9, 7), ink, { name:'seatElbow' });
    elbow.position.set(side * A[1][0], A[1][1], A[1][2]);
    g.add(elbow);
    /* 手：掌（压扁的球）+ 沿**前臂轴向**推到袖口之外 0.030 ⇒ 袖 → 腕 → 掌三段分明。
       ⚠️ 掌 0.050 比前臂 0.046 大一圈、比旧袖管 0.065 小一圈 —— 这才是手的比例。
       2026-10-06 半写实：掌由袍色换**肤色**（坐姿的袖已拆上臂/前臂两段、袖口环独立，
       露出的就是"手"本身，用袍色反而读不出手）。⚠️ 名字 seatClump 不改 —— 探针
       按它实测手位（2026-10-05 的门禁记过这笔账）。 */
    const [hx, hy, hz] = A[3];
    const [px, py, pz] = A[2];
    const ux = hx - px, uy = hy - py, uz = hz - pz;
    const uL = Math.hypot(ux, uy, uz) || 1;        // 前臂轴向（局部坐标；g 的椭圆缩放另算）
    const OUT = 0.030;                              // 掌心推到腕口之外的距离
    const palm = mesh(new THREE.SphereGeometry(0.050, 9, 7), figSkinMat, { name:'seatClump' });
    palm.position.set(side * (hx + ux / uL * OUT), hy + uy / uL * OUT, hz + uz / uL * OUT);
    palm.scale.set(1.10, 0.80, 1.15);               // 压扁成"掌"，不是球
    g.add(palm);
    /* 袖口环：**套在手腕上**（= 腕口那一点）、轴向前臂。
       旧版按屏幕方向硬写 rotation.x = 1.2 —— 那是给"负手"那条胳膊配的角度，
       坐姿一换姿态，环就斜着切开袖子。改用 setFromUnitVectors 由轴向定姿，与姿态无关。
       半径 0.052 略大于前臂 0.046：不这样它整体缩在袖里，等于没画。 */
    const cuff = mesh(new THREE.TorusGeometry(0.052, 0.008, 5, 12), inkLight, { name:'seatCuff' });
    cuff.position.set(side * hx, hy, hz);
    cuff.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1),
      new THREE.Vector3(side * ux, uy, uz).normalize());
    g.add(cuff);
  }
}
function buildSeatedHead(root, pose, hair, NECK_Y){
  /* 头 + 发髻 + 簪（与站姿同一套尺寸/构件；坐姿低头角度按姿态给：
     对弈要盯着盘面 ⇒ 0.40；抚琴盯着弦 ⇒ 0.30；其余 0.24 同站姿）
     头球用脸贴图（2026-10-06 半写实，同站姿：16×13 分段 + figFaceMatA）。 */
  const headG = new THREE.Group();
  headG.position.set(0, NECK_Y + 0.135, 0.03);
  headG.rotation.x = pose === 'go' ? 0.15 : (pose === 'qin' ? 0.30 : 0.24);
  headG.add(mesh(new THREE.SphereGeometry(0.078, 16, 13), figFaceMatA, { name:'seatHead' }));
  /* 鼻梁（2026-10-21 绿框：鼻子只画在贴图上、几何是纯球 ⇒ 侧面没有鼻子=面具感）。
     小小一颗肤色 bump 压在画上去的鼻梁处（眼下脸面上），正面几乎看不见、
     侧面给出鼻梁剪影。r=16mm、仅凸出脸面 ~6mm（别做成鹰钩鼻）。 */
  const nose = mesh(new THREE.SphereGeometry(0.016, 10, 8), figSkinMat, { name:'seatNose' });
  nose.scale.set(0.72, 1.05, 0.85); nose.position.set(0, -0.012, 0.070); headG.add(nose);
  /* 坐姿同补下颌（与站姿同尺寸：两姿势同框必须是一套头，见本文件顶部"逐字对齐"）。 */
  const seatJaw = mesh(new THREE.SphereGeometry(0.062, 12, 10), figSkinMat, { name:'seatJaw' });
  seatJaw.scale.set(0.80, 0.78, 0.92);
  seatJaw.position.set(0, -0.042, 0.024);
  headG.add(seatJaw);
  const knot = mesh(new THREE.SphereGeometry(0.030, 8, 7), hair, { name:'seatKnot' });
  knot.position.set(0, 0.098, -0.020);
  headG.add(knot);
  const pinMat = new THREE.MeshStandardMaterial({ color:0xC9CDB8, roughness:0.6, metalness:0.0, envMapIntensity:0.5 });
  const pin = mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.100, 6), pinMat, { name:'seatPin' });
  pin.rotation.order = 'ZYX';
  pin.rotation.set(0, 0.55, Math.PI / 2 + 0.14);
  pin.position.set(0, 0.088, -0.020);
  headG.add(pin);
  const pinAxis = new THREE.Vector3(-0.824, -0.122, 0.505);
  for (const e of [-1, 1]){
    const bead = mesh(new THREE.SphereGeometry(0.013, 7, 6), pinMat, { name:'seatPinBead' });
    bead.position.set(pinAxis.x * 0.050 * e, 0.088 + pinAxis.y * 0.050 * e, -0.020 + pinAxis.z * 0.050 * e);
    headG.add(bead);
  }
  root.add(headG);            // ⚠️ 头挂 root（不挂 g）：不参与躯干椭圆缩放（同站姿）
  /* 颈（肤色，2026-10-06 半写实）：同站姿 —— 填"衣缘顶(0.994) → 头底(1.049)"那段透缝。
     圆柱 y 0.95~1.09：下端没入立领、上端没入头球，露中段 ~5cm。挂 root。 */
  const seatNeck = mesh(new THREE.CylinderGeometry(0.052, 0.060, 0.14, 10), figSkinMat, { name:'seatNeck' });
  seatNeck.position.y = 1.02;
  root.add(seatNeck);
  return { headG, seatNeck };
}
function wireSeatedFigureRig(root, g, headG, seatNeck, HIP_Y){
  /* ══ 动作层（2026-10-21）：坐姿也要能动 ─────────────────────────────────────
     · figSpine：髋部枢轴（HIP_Y=0.510）。躯干袍 g + 头 + 颈进去；腿层 gl **留在 root**
       （大腿/小腿不在脊柱上，跟着一起转就变成"人整个往前倒"）。
     · figArmR/L：肩点枢轴。坐姿的袖是**上臂/前臂两段**（与站姿的单根 tube 不同），
       两段都是顶点写在几何里的 TubeGeometry ⇒ 各自平移几何再入组。
     默认 rotation=0 ⇒ 子件世界位置不变（与站姿同一手法：子件 y 减枢轴高、枢轴再补回去）。 */
  const SPINE_H = HIP_Y;
  const spine = new THREE.Group();
  spine.name = 'figSpine';
  spine.position.set(0, SPINE_H, 0);
  root.add(spine);
  g.position.y -= SPINE_H;
  headG.position.y -= SPINE_H;
  seatNeck.position.y -= SPINE_H;
  spine.add(g); spine.add(headG); spine.add(seatNeck);
  root.userData.spine = spine;
  root.userData.head = headG;
  root.userData.headBase = headG.rotation.x;
  {
    const SHX = 0.180, SHY = 0.862, SHZ = 0.028;   // 肩 = SLEEVE 点列第 0 点（坐姿）
    const arms = { R: null, L: null };
    for (const side of [-1, 1]){
      const pv = new THREE.Group();
      pv.name = side > 0 ? 'figArmR' : 'figArmL';
      pv.position.set(side * SHX, SHY, SHZ);
      g.add(pv);
      const armPick = [];
      for (const o of g.children.slice()){
        if (!o.isMesh) continue;
        let cx;
        if (o.name === 'seatSleeveUpper' || o.name === 'seatForearm'){
          o.geometry.computeBoundingBox();
          const bb = o.geometry.boundingBox;
          cx = (bb.min.x + bb.max.x) * 0.5;
        } else if (o.name === 'seatElbow' || o.name === 'seatClump' || o.name === 'seatCuff'){
          cx = o.position.x;
        } else continue;
        if (Math.abs(cx) < 0.02 || Math.sign(cx) !== side) continue;
        if (o.name === 'seatSleeveUpper' || o.name === 'seatForearm'){
          const g2 = o.geometry.clone();
          g2.translate(-side * SHX, -SHY, -SHZ);
          o.geometry = g2;
          o.position.set(0, 0, 0);
        } else {
          o.position.x -= side * SHX;
          o.position.y -= SHY;
          o.position.z -= SHZ;
        }
        armPick.push(o);
      }
      for (const o of armPick) pv.add(o);
      arms[side > 0 ? 'R' : 'L'] = pv;
    }
    root.userData.arms = arms;
  }
}
/* 被 08-assemble 的座位/抚琴延迟装配块 import，故 export；其余工厂保持不导出。 */
export function makeSeatedScholar({ x = 0, z = 0, y, yaw = 0, s = 1, pose = 'go', skin = 'indigo' } = {}){
  const root = new THREE.Group();
  root.position.set(x, y === undefined ? groundHeight(x, z) : y, z);
  root.userData.baseY = root.position.y;     // 同站姿：11-loop 每帧会写 position.y
  root.rotation.y = yaw;
  root.rotation.z = 0.015;                   // 坐姿的重心微偏比站姿（0.03）小
  root.scale.setScalar(s);
  const g = new THREE.Group();               // 躯干层：只它吃椭圆截面缩放（头不跟着压扁）
  g.scale.set(FIG_EW, 1, FIG_ED);
  root.add(g);
  /* 腿/垂布层：⚠️ **只吃横向加宽、不吃前后压扁** —— 大腿与小腿的长度是它们自己的形状，
     再乘一次 FIG_ED(0.82) 会让前伸量凭空短 18%（要按压缩比反算 z 才能对上桌子，太脆）。 */
  const gl = new THREE.Group();
  gl.scale.set(FIG_EW, 1, 1);
  root.add(gl);
  const P = FIG_PALETTE[skin] || FIG_PALETTE.indigo;
  const ink      = figSilk(P.robe, 0.92);
  const inkLight = figSilk(P.trim, 0.85, { sheen: 0.6 });
  const hair     = figMat(FIG_HAIR, 0.90);
  const sashMat  = figSilk(P.sash, 0.88, { gold: true, sheen: 1.0 });
  /* 半写实（2026-10-06）：同站姿 —— 织纹挂接（白底乘色，color 不动）；头用成人脸。 */
  ink.map = figClothTexture('robe');       ink.needsUpdate = true;
  inkLight.map = figClothTexture('trim');  inkLight.needsUpdate = true;
  sashMat.map = figClothTexture('sash');   sashMat.needsUpdate = true;
  /* 关键高度：全部由坐面推出 + 与站姿同源的两段长度
       腰 HIP_Y = 0.510 · 肩 SHO_Y = 0.880 · 颈顶 NECK_Y = 1.000 · 头心 1.135 */
  const HIP_Y = SEAT_H + SEAT_SUP, SHO_Y = HIP_Y + 0.370, NECK_Y = SHO_Y + 0.120;
  const prof = [
    new THREE.Vector2(0.001, 0.392),          // 裙底（悬在凳腰之上，露出鼓凳下半截）
    new THREE.Vector2(0.214, 0.408),
    new THREE.Vector2(0.228, 0.455),
    new THREE.Vector2(0.206, 0.492),
    new THREE.Vector2(0.164, HIP_Y),          // 0.510 腰（同站姿 0.150 略放）
    new THREE.Vector2(0.172, HIP_Y + 0.220),  // 0.730 胸
    new THREE.Vector2(0.186, SHO_Y),          // 0.880 肩（同站姿 0.186）
    new THREE.Vector2(0.062, NECK_Y - 0.030), // 0.970 颈
    new THREE.Vector2(0.001, NECK_Y),         // 1.000
  ];
  const robe = mesh(new THREE.LatheGeometry(prof, 18), ink, { name:'seatRobe' });
  g.add(robe);
  /* 大腿团：水平前伸。半径 0.128、中心线 0.446~0.470 ⇒ 顶面 0.598 < 桌面下沿 0.62，
     即"膝能伸到桌沿下"而不顶穿桌面（石桌桌面是 y 0.62~0.72 的圆盘，见 14-props）。 */
  gl.add(mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0.470, -0.015),
    new THREE.Vector3(0, 0.458, 0.135),
    new THREE.Vector3(0, 0.446, 0.285),
  ]), 8, 0.128, 8, false), ink, { name:'seatThigh' }));
  /* 膝前垂布：从膝落到地面（坐姿剪影的"竖笔"），上端接大腿、下端略后收。
     z 取 0.295：与大腿前缘（0.285+0.128=0.413）搭上，不留缝。 */
  const shin = mesh(new THREE.CylinderGeometry(0.126, 0.104, 0.455, 12), ink, { name:'seatShin' });
  shin.position.set(0, 0.228, 0.295);
  gl.add(shin);
  /* 腰带（坐姿的腰比站姿低 0.31，必须跟着走；半径按 y=0.585 处的袍半径 0.167 外放 9mm）
     ⚠️ 腰带/衣缘/交领的**网格名沿用 `scholar*`**（不是 `seat*`）：
     probe/figure-audit.mjs 按 `/^(scholar|child)(Sash|Lapel|Hem)$/` 数件数，
     改名会让它报"腰带不存在 / 交领 0 条 / 下摆衣缘 0 个"——**判据滞后于产品**那一类假红。
     语义上也成立：坐姿穿的就是同一套直裰（腰带/衣缘/交领），只是身子坐下了。 */
  const sashBand = mesh(new THREE.CylinderGeometry(0.174, 0.178, 0.060, 16, 1, true), sashMat, { name:'scholarSash' });
  sashBand.position.y = 0.585;
  g.add(sashBand);
  const sashKnot = mesh(new THREE.SphereGeometry(0.036, 8, 7), sashMat, { name:'scholarSashKnot' });
  sashKnot.position.set(0, 0.585, 0.150);
  sashKnot.scale.set(1.1, 0.8, 0.65);
  g.add(sashKnot);
  /* 下摆衣缘：给坐姿的裙底一条终止线（同站姿"花瓶轮廓"的那道缘，位置改到裙底 0.428） */
  const hem = mesh(new THREE.CylinderGeometry(0.232, 0.222, 0.048, 18, 1, true), inkLight, { name:'scholarHem' });
  hem.position.y = 0.428;
  g.add(hem);
  /* 立领（与站姿同款，位置 = 肩 + 0.06） */
  const collar = mesh(new THREE.CylinderGeometry(0.066, 0.072, 0.075, 10), ink, { name:'seatCollar' });
  collar.position.y = SHO_Y + 0.060;
  g.add(collar);
  const collarEdge = mesh(new THREE.CylinderGeometry(0.0665, 0.0665, 0.012, 10), inkLight, { name:'seatCollarEdge' });
  collarEdge.position.y = SHO_Y + 0.092;
  g.add(collarEdge);
  /* 后领中缝：只画到腰背（坐姿的下摆在后腰断开，往下是凳子） */
  const seam = mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, SHO_Y + 0.080, -0.075),
    new THREE.Vector3(0, SHO_Y, -0.196),
    new THREE.Vector3(0, HIP_Y + 0.220, -0.182),
    new THREE.Vector3(0, HIP_Y, -0.164),
  ]), 12, 0.011, 5), inkLight, { name:'seatSeam' });
  g.add(seam);
  /* 交领：点列 = 站姿那组整体下移 0.31（腰以上同形） */
  for (const side of [-1, 1]){
    const pts = [[0.050, 0.925], [0.030, 0.790], [0.005, 0.640], [-0.028, 0.568]];
    const lapel = new THREE.CatmullRomCurve3(pts.map(([ax, y]) => {
      const x = side * ax, r = profR(prof, y) + 0.012;
      return new THREE.Vector3(x, y, Math.sqrt(Math.max(r * r - x * x, 0.0004)));
    }));
    g.add(mesh(new THREE.TubeGeometry(lapel, 12, 0.016, 5, false), inkLight, { name:'scholarLapel' }));
  }
  buildSeatedSleeves(g, pose, ink, inkLight);
  const { headG, seatNeck } = buildSeatedHead(root, pose, hair, NECK_Y);
  wireSeatedFigureRig(root, g, headG, seatNeck, HIP_Y);
  root.userData.breathPhase = jr() * TAU;
  root.userData.robe = robe;
  /* ⚠️ 坐姿的"接地面"不是脚底（= baseY），而是**坐面**：人物原点在凳心、正下方就是石凳，
     probe/figure-foot-guard.mjs 从天上往下打射线拿到的第一个面是**凳面**。
     所以这里显式声明"身体从 baseY + contactY 处落在支撑面上"，门禁照此比对 ——
     它同时也把"人真的坐在凳子上"这件事变成了一条可判定的断言（而不是只看脚底贴不贴地）。 */
  root.userData.contactY = SEAT_H;
  root.traverse(o => { if (o.isMesh) o.userData.noMerge = true; });
  figures.push(root);
  return root;
}
