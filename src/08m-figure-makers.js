// 08m-figure-makers.js — 2026-12-18 硬化批二十六：自 08b-figures.js 原 L22–L104（共享状态：jr/WR 两条布局流 + 造型/服色注释 + FIG_HAIR / FIG_PALETTE）与 L117–L539（figures 数组 + makeScholar）整块搬出（516 行 = 头注释 4 + import 5 + 空行 1 + 原文 506；逐行原文未改，原文 6 处 export 原样保留）。
// 内容：makeScholar 点景人物工厂（先生/仕女/观鱼巡游者/井边汲水/马夫等站姿人物）；jr = mulberry32(20260924) 呼吸相位流（每次建人固定吃 1 个 ⇒ 跳过建人也要等量补回）；WR = mulberry32(20261009)（只给 08l 看烟花一家建场用）；FIG_HAIR / FIG_PALETTE 服色真值（figure-audit 判色）；figures 建场登记数组（建场仍由 08b 的 buildFigures 调用）。
// 依赖：THREE（vendor）、mesh（03-factory）、groundHeight（05-water）、TAU / mulberry32（00-config）、08k-figure-dress 的 figMat / figSilk / addHemFlutter / figSkinMat / figFaceMatA / figClothTexture / FIG_EW / FIG_ED / profR；不 import 08b（08b 单向 import 本模块并原样转出同名绑定 ⇒ 不成环）。
// 调用方零改动：08b-figures.js import 后 export 同一绑定，08-assemble / 08l-figure-watchers / 16d-actor-finish / main 的 import 与调用点原文不动；makeChildScholar / makeSeatedScholar 暂留 08b，后续批次再搬。
import { THREE } from '../vendor.js';
import { mesh } from './03-factory.js';
import { groundHeight } from './05-water.js';
import { TAU, mulberry32 } from './00-config.js';
import { figMat, figSilk, addHemFlutter, figSkinMat, figFaceMatA, figClothTexture, FIG_EW, FIG_ED, profR } from './08k-figure-dress.js';

/* ── 布局专用抖动流（2026-09-23 · T0）：从 08-assemble.js:9-17 原样搬入。
   本模块两处用途：人物呼吸相位（建场）与看烟花一家的相位/跳跃（建场）。
   ⚠️ 08-assemble 的假山补石仍在用 jr ⇒ 那边 import { jr } 回去，流对象还是同一枚，顺序不变。 */
export const jr = mulberry32(20260924);
export const WR = mulberry32(20261009);

/* ══ 人物 · 点景人物（彩色剪影）（样稿：先过用户审，再铺日程系统）══
   用户前史："之前的AI把人物做得跟鬼一样" —— 病根是低模硬追写实五官/人体结构，
   正好落进恐怖谷。这条路线不动摇：**以形写神**，五官一个面都不建。
   · 宽袍大袖的 lathe 轮廓（江南直裰 A 形剪影，衣纹交给光影，不做面）
   · 无脸：圆头+发髻，五官一个面都不建
   · 姿态"负手观荷"：双袖拢到身后、俯首
   · 2026-09-18 上色：单色墨蓝剪影 → **四分区分色**（袍身 / 腰带 / 衣缘 / 发髻），
     色值与明度定标见下方 FIG_PALETTE（量出来的，不是调的）。
     无脸剪影认身份全靠**色块分区 + 姿态**这两条。
   · 呼吸微动 0.6% —— 剪影的"活"就靠这一口气 */
/* 人物服色（2026-09-18 · 老黄给的风俗画参考图）—— 色值来自 probe/figure-palette.mjs 实测。
   ⚠️ 抄的是参考图的**色相策略**，不是它的明度：参考图是"褪色绢本"（背景暗部 L≈90），
   本场景背景低饱和区 L≈178（粉墙/水面/天空），照抄明度＝把衣服压成灰点。
   本场景的**冷色是空位**（蓝 1.1% + 青 0.4%），植被绿却占 39% —— 穿冷色＝独占色相。
   trim 由原来的冷灰 0xB9C2CE 改米白：暖衣缘贴冷袍身，两段都读得出来。
   ⚠️ **草坪是绿底**：袍色若与植被绿（实测 #457441）同族，人一遭放上草坪就没了 ——
   首版把松绿 #5F8467 给了童袍，样张里那孩子与草坪只有 ΔRGB 49，几乎看不见（老黄给的是
   风俗画参考图，画里人站在石头/木构上，天然没这个问题；我们的人站在草地上，得自己兜）。
   所以**站草坪上的角色一律用非绿色相**（宝蓝/天青/秋香），绿色系只留给水榭平台上的角色。
   ⚠️ 色值改错不报错、不崩、不触发任何门禁 —— 由 probe/figure-audit.mjs 把守。 */
export const FIG_HAIR = 0x1C2029;
export const FIG_PALETTE = {
  indigo:  { robe:0x4A6C9B, trim:0xDCD3BE, sash:0x2A3550 },   // 宝蓝 · 先生晨课（草坪）L=104
  /* 天青 · 书童（草坪）—— **刻意提亮**：同框的蓝袍 L=104，深天青 #6E9C93 只差 42，
     提亮到 L=162 后与蓝袍差 58、与草坪差 60，两头都有余量（首版就是这一对余量只剩 1） */
  celadon: { robe:0x7FADA2, trim:0xE8E0CC, sash:0x3A5B55 },
  ochre:   { robe:0xA8804E, trim:0xE8DFC8, sash:0x5A4224 },   // 秋香 · 书童（草坪）
  moss:    { robe:0x5F8467, trim:0xDDD6C2, sash:0x2F4634 },   // 松绿 · 午后品茗（水榭平台，不在草坪）
  lily:    { robe:0x7E6FA6, trim:0xE0D6C8, sash:0x39305A },   // 藕荷 · 夜步（游廊）
  /* 坐姿二人（对弈 · 东草坪石桌）：**必须新开两个色相**，不能复用现役那三个。
     figure-audit 的"同框可区分"只约束 **slot 重叠**的角色对，而现役五色恰恰卡在这里：
     坐姿取 12.5~18 只与 moss(午后品茗 12~18) 同框，而 moss↔indigo 只有 61、moss↔ochre 88 ——
     复用 indigo/ochre 会直接进"同框"那组、且 indigo 只剩 1 点余量（阈值 60）。
     下面两色对现役五色的最小距离：绛紫 68（vs ochre）、藏青 52（vs indigo，两者 slot 不重叠、
     不参与判定，故可取）。两色对**草坪绿 #457441** 分别是 92 / 72，都过 LAWN_D 60。 */
  plum:    { robe:0xB0306A, trim:0xF0E6D8, sash:0x5A1A33 },   // 绛紫改鲜艳玫红（2026-10-26：下棋人素暗，看不出大户）
  navy:    { robe:0x2E5FAA, trim:0xE8EEF8, sash:0x1B2E66 },   // 藏青改宝蓝鲜亮（同上）
  /* 石青 · 抚琴（水榭临水）。它和上面两色同在 12.5~18 档、又与该档的 moss 同框，
     所以要求 ≥60 的伙伴是 {moss, plum, navy}：实测 67 / 94 / 100，全部有余量。
     与 indigo/lily 只差 50/33，但那两色分别属 7.5~12 / 18~23 档，**永不与它同框**
     （figure-audit 的"同框可区分"只约束 slot 重叠的对，这是该判据的既定口径）。 */
  slate:   { robe:0x6E8CA8, trim:0xE4DED0, sash:0x2E4257 },   // 石青 · 抚琴（水榭，临水）
  /* 朱红 · 看烟花的三童之末（2026-10-05 · 与 12-env 的春节烟花配套）。
     为什么必须新开一色、不能复用现役五色：这五个人的 slot 全是 18~23（与"夜步"同档），
     **必然互相同框** ⇒ figure-audit 的"同框可区分"要求两两 ΔRGB ≥ 60。现役非绿色相里
     只剩 moss（67~79 勉强过、但它对草坪绿只有 49 —— 站草坪等于隐身，见本表开头的血泪），
     所以取春节的一抹红开新色。实测（口径同 figure-palette 的 RGB 欧氏距离）：
       · 与同框四人：plum 84.8 / navy 166.5 / celadon 178.4 / ochre 82.7（最小 82.7）
       · 与**重叠时段**的"夜步"lily(18~23) 149.7（最小 62.1 是 celadon，见上）
       · 与草坪绿 #457441 = 138.2（LAWN_D 60 的 2.3 倍，站草坪读得出来）
       · L=84.7 ≥ 70（非近黑剪影）；与 trim 差 136.9、与 sash 差 53.5（都 ≥ 25）
     取色理由：朱红是"年"的颜色，夜里的篝火色相在冷月夜里也立得住（与月光/雪意的青蓝互补）。 */
  vermilion:{ robe:0xC0392B, trim:0xEBDCC6, sash:0x4A1410 },   // 朱红 · 看烟花的孩童
  /* ── 2026-10-05 · 观鱼人 / 仕女：两人都取 **7.5~12 晨档** —— 这是全天最空的一档，
     与之重叠的现役色只有 indigo(先生)、celadon(书童甲)、ochre(书童乙)。
     ⚠️ 两人彼此也同框 ⇒ 它们之间也要 ≥60。
     实测（口径同 figure-palette 的 RGB 欧氏距离，对**同档四色**取最小值）：
       · 月白 vs indigo 181 / celadon 106 / ochre 169 / 丁香 88 ⇒ 最小 88
       · 丁香 vs indigo 106 / celadon  61 / ochre 113 / 月白 88 ⇒ 最小 61
     两色对草坪绿 #457441 分别是 228 / 162（LAWN_D 60 的 3.8 / 2.7 倍）。
     ⚠️ 月白偏亮（L=213），所以它的 **trim 必须取深色**（0x4E5866）—— 照别的角色那样用
     浅玉色衣缘的话，与袍身明度差只有个位数、交领读不出来（figure-audit 会红）。 */
  moonwhite:{ robe:0xCFD6DA, trim:0x4E5866, sash:0x2A3550 },   // 月白 · 观鱼人（拱桥）
  lilac:   { robe:0xA98BBF, trim:0xE0D6C8, sash:0x4A3A5E },   // 丁香 · 仕女（井边）
  /* 赭红 · 马夫（马厩 · 2026-10-12 补开）。**为什么必须新开一色**：马夫的 slot 是 7.5~18
     （晨+午都在场），与 7.5~12 的**书童乙**重叠；原先他直接复用了 `ochre`，于是这一对
     slot 重叠且**同色**（#A8804E ↔ #A8804E，ΔRGB=0）—— 正是 figure-audit「同框可区分」
     （slot 重叠对要求 ΔRGB ≥ 60）会红的那种缺陷。不去动档期（会丢掉晨间喂马），也不借
     别人的色（`vermilion` 是朱红孩童的），照本表既有体例新开一色。
     实测（口径同 figure-palette 的 RGB 欧氏距离，对**所有 slot 重叠色**取最小值）：
       · ochre 80.0 / plum 72.0 / moss 116.9 / navy 141.0 / indigo 152.1 / slate 160.0 /
         celadon 170.9 / lilac 171.6 / moonwhite 241.3 ⇒ 最小 **72.0**（vs plum，余量 12）
       · 与草坪绿 #457441 = 110.8（马厩建在草皮上，LAWN_D 60 的 1.8 倍）
       · L=78.4 ≥ 70（非近黑剪影）；与 trim 差 144.9、与 sash 差 38.0（都 ≥ 25）
     ⚠️ 取色时**别往下压暗**：同一色相的 0x7A2E2E 明度只有 62.1 < 70，会反而红「近黑剪影」那条。 */
  russet:  { robe:0xA03A28, trim:0xE8DFC8, sash:0x4A2018 },   // 赭红 · 马夫（马厩）
};
export const figures = [];
function buildScholarRobe(g, ink, inkLight, sashMat){
  const prof = [
    new THREE.Vector2(0.001, 0),
    new THREE.Vector2(0.195, 0.01),
    new THREE.Vector2(0.225, 0.16),
    new THREE.Vector2(0.160, 0.55),
    new THREE.Vector2(0.150, 0.82),    // 腰（收窄 → 拉头身比）
    new THREE.Vector2(0.172, 1.04),
    new THREE.Vector2(0.186, 1.19),    // 肩（加宽 20%）
    new THREE.Vector2(0.062, 1.28),    // 颈
    new THREE.Vector2(0.001, 1.31),
  ];
  const robe = mesh(new THREE.LatheGeometry(prof, 18), ink, { name:'scholarRobe' });
  addHemFlutter(robe, 0.55);              // polish7：袍摆随风（膝上 0.55m 以下）
  g.add(robe);
  /* 腰带（2026-09-18）：参考图里人人束腰 —— 一道对比色横带把袍身切成上下两段，
     是小尺寸下最省成本的"衣服感"信号（没有它，彩色袍身仍读成一块色团）。
     半径按 y=0.845 处的袍半径（≈0.1525）外放约 1cm；结放在正前，给正面机位一个信息点。 */
  const sashBand = mesh(new THREE.CylinderGeometry(0.163, 0.167, 0.062, 16, 1, true), sashMat, { name:'scholarSash' });
  sashBand.position.y = 0.845;
  g.add(sashBand);
  const sashKnot = mesh(new THREE.SphereGeometry(0.036, 8, 7), sashMat, { name:'scholarSashKnot' });
  sashKnot.position.set(0, 0.845, 0.148);
  sashKnot.scale.set(1.1, 0.8, 0.65);
  g.add(sashKnot);
  /* 下摆衣缘（第六轮）：加它是因为自视样张发现整体是**花瓶轮廓** —— 回转体 + 下摆外扩
     （y=0.16 处 0.225 > 肩 0.186）没有终止线，读作一只瓷瓶。一道浅色横缘把下摆"切断"，
     和腰带同款思路（最省成本的"衣服感"信号）。半径按 profR 在 y=0.02/0.07 处各取 +9mm。 */
  const hem = mesh(new THREE.CylinderGeometry(0.216, 0.206, 0.05, 18, 1, true), inkLight, { name:'scholarHem' });
  hem.position.y = 0.045;
  g.add(hem);
  // 立领（第三轮加高 + 浅色上缘 —— "无脖"读成"高领"）
  /* ⚠️⚠️ 2026-10-16 收窄筒身（老黄："马夫这个头和颈，太搞笑了"）——
     原先立领是 (0.066, 0.072)、再乘躯干层的椭圆缩放 (FIG_EW 1.15, FIG_ED 0.82)，
     正面半宽 0.066×1.15 = **7.6cm**，而里面的脖子只有 0.040~0.047 ⇒ 四周留着
     **2~4cm 的空腔**：半球头 + 细脖 + 一圈宽领口 = 截图里那根从灯罩里伸出来的杆子。
     收成 (0.0560, 0.0595) / 上缘 0.0565 ⇒ 正面半宽 6.4cm，与 0.047 的脖子只差 1.7cm，
     是"领口贴着脖子"而不是"脖子插在筒里"。
     ⚠️ 连带三处必须同步，否则领口的浅色缘会**悬空/穿模**（缘本来就只比领大 0.5mm）：
        · collarEdge 外径 0.0665 → 0.0565；
        · 后领中缝 seamCurve 的起点 z 从 −0.075 收到 −0.064（原来在领内壁上）；
        · 交领 lapel 的起点 x 从 0.050 收到 0.044（原本戳在领筒外壁上）。
     ⚠️ 不动脖子本身：0.040→0.047 已经是"成人脖子"的比例，怪的是领口不是脖子
        （加粗脖子会把脖子做成一根柱子，那是另一个方向的错）。 */
  const collar = mesh(new THREE.CylinderGeometry(0.0560, 0.0595, 0.075, 10), ink, { name:'scholarCollar' });
  collar.position.y = 1.25;
  g.add(collar);
  const collarEdge = mesh(new THREE.CylinderGeometry(0.0565, 0.0565, 0.012, 10), inkLight, { name:'scholarCollarEdge' });
  collarEdge.position.y = 1.282;
  g.add(collarEdge);
  // 后领中缝（第四轮：box 埋进了袍内 —— 改为**贴背曲线管**，沿袍背 S 轮廓全段外凸 1cm）
  const seamCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 1.26, -0.064),   // 颈后（领壁内侧，不穿出领口）
    new THREE.Vector3(0, 1.19, -0.196),   // 肩背（袍背 -0.186，外凸 1cm）
    new THREE.Vector3(0, 1.04, -0.182),
    new THREE.Vector3(0, 0.82, -0.160),  // 腰背
    new THREE.Vector3(0, 0.55, -0.170),
    new THREE.Vector3(0, 0.30, -0.205),
    new THREE.Vector3(0, 0.14, -0.235),   // 下摆
  ]);
  const seam = mesh(new THREE.TubeGeometry(seamCurve, 14, 0.011, 5), inkLight, { name:'scholarSeam' });
  g.add(seam);
  /* 交领（第六轮 · 老黄选 B）：两条衣缘自颈侧斜下、在胸前**交叉**（"交"的由来）。
     参考图里人人有交领，那是"一眼汉服"的构件；没有它，正面看就是一件圆筒色块。
     z 由 profR 按袍身轮廓实时算出 + 外凸 1.2cm —— 贴弧面，既不穿模也不悬空。 */
  for (const side of [-1, 1]){
    const pts = [[0.044, 1.235], [0.030, 1.10], [0.005, 0.95], [-0.028, 0.875]];
    const lapel = new THREE.CatmullRomCurve3(pts.map(([ax, y]) => {
      const x = side * ax, r = profR(prof, y) + 0.012;
      return new THREE.Vector3(x, y, Math.sqrt(Math.max(r * r - x * x, 0.0004)));
    }));
    g.add(mesh(new THREE.TubeGeometry(lapel, 12, 0.016, 5, false), inkLight, { name:'scholarLapel' }));
  }
  /* 双袖：**姿态决定手在哪里**（第六轮修）。
     ⚠️ 原来无论什么姿态都画"负手"（袖管拢到身后），于是「执卷读书」时**书卷悬在胸前没人拿**、
     正面看两条袖子还横向支出去像一对翅膀 —— 姿态与道具各画各的，这种不一致不报错、只能看图发现。
     点列都按 +x 侧给，-x 侧靠 `side` 镜像。
       back 负手（默认）：肩头→肘后外顶→前臂内收 35°→拢手，另挂垂布到膝
       read 捧卷：肘外张、前臂收到胸前书卷两端（卷在 y=1.04 / z=0.15 / x=±0.23）
       take 持盏：右手前举到茶盏（盏在 x=0.15 / y=0.96 / z=0.12），只用于茶姿的右侧 */
  return robe;
}

function buildScholarSleeves(g, pose, ink, inkLight){
  const SLEEVE = {
    back:  { pts: [[0.180, 1.15, 0.030], [0.275, 0.99, -0.105], [0.098, 0.81, -0.215], [0.052, 0.72, -0.228]],
             drape: true },
    read:  { pts: [[0.180, 1.150, 0.030], [0.215, 0.950, 0.045], [0.195, 0.990, 0.130], [0.175, 1.020, 0.200]],
             drape: false },
    take:  { pts: [[0.180, 1.15, 0.030], [0.240, 1.035, 0.030], [0.198, 0.975, 0.100], [0.150, 0.960, 0.128]],
             drape: false },
    /* point 抬臂指天（2026-10-05 · 看烟花的那位大人）：只换点列 —— 袖管/肘球/袖口环/拢手球
       全是同一套构件，"姿态决定手在哪里"这条纪律不破。肩→手 = (−0.06, 0.59, 0.15) 长 0.61，
       与直裰的臂长一致；手落在 y=1.74 / 头心 1.445 + 头半径 0.086 ⇒ **高过头顶 21cm**，
       "指天"在剪影上读得出来。⚠️ drape 必须 false：垂布是"负手"那条胳膊的配件。 */
    point: { pts: [[0.180, 1.150, 0.030], [0.262, 1.330, 0.060], [0.200, 1.560, 0.120], [0.120, 1.740, 0.180]],
             drape: false, cuffAxis: true },
    /* draw 双手前下（2026-10-05 · 仕女俯身汲水）：两臂**对称**向前下方伸，手落在
       y≈0.84 / z≈0.25 —— 与井圈（外径 0.72、台面高 0.42）在视线上正好是"扶着井绳"的位置。
       与 point 一样只换点列，袖管/肘球/袖口环/拢手球共用同一套构件。 */
    /* draw 双手前下（2026-10-05 · 仕女俯身汲水）：两臂**对称**向前下方伸。
       ⚠️ 关键是**手相对肩的方向**，不是手的绝对位置：第一版给 (0.84, 0.245) 相对肩 (1.15,0.03)
       只是"前 0.22 / 下 0.31" ⇒ 离垂直只有 35°，出图判读三次都是"手垂在身侧、略前"。
       现在改成前 0.43 / 下 0.18（离垂直 ~68°）—— 这才是"伸手够井"的形态。
       手落在 y≈0.975 / z≈0.455，与井圈（外径 0.72、台面高 0.42）在视线上正好扶着井绳。 */
    draw:  { pts: [[0.180, 1.150, 0.030], [0.235, 1.090, 0.180], [0.210, 1.020, 0.330], [0.180, 0.975, 0.455]],
             drape: false, cuffAxis: true },
    /* down 单手前伸下指（2026-10-05 · 观鱼人）：**只用右侧那条胳膊**（左侧仍是负手）——
       与 point 同一套写法。⚠️ 同上：手相对肩要"前 0.49 / 下 0.19"（离垂直 ~69°），
       第一版"前 0.21 / 下 0.36"（30°）读出来是"手垂在身侧"。 */
    down:  { pts: [[0.180, 1.150, 0.030], [0.230, 1.075, 0.175], [0.205, 1.010, 0.360], [0.175, 0.965, 0.520]],
             drape: false, cuffAxis: true },
  };
  for (const side of [-1, 1]){
    const A = SLEEVE[pose === 'read' ? 'read'
                   : pose === 'draw' ? 'draw'
                   : (pose === 'pointDown' && side > 0) ? 'down'
                   : (pose === 'point' && side > 0) ? 'point'
                   : (pose === 'tea' && side > 0) ? 'take' : 'back'];
    const V = ([ax, ay, az]) => new THREE.Vector3(side * ax, ay, az);
    const sl = new THREE.CatmullRomCurve3(A.pts.map(V));
    g.add(mesh(new THREE.TubeGeometry(sl, 9, 0.065, 6, false), ink, { name:'scholarSleeve' }));
    // 肘尖（第五轮根因：肘球 0.062 < 袖管 0.065，完全埋在袖里 —— 沿点列第 2 点外移突破袖缘）
    const elbow = mesh(new THREE.SphereGeometry(0.055, 8, 7), ink, { name:'scholarElbow' });
    elbow.position.set(side * A.pts[1][0] * 1.16, A.pts[1][1], A.pts[1][2]);
    g.add(elbow);
    if (A.drape){
      // 垂布：自肘下向膝上垂落，起点离袖身留 2~3cm 缝隙（背光下才读得出层次）
      const dr = new THREE.CatmullRomCurve3([
        new THREE.Vector3(side * 0.150, 0.90, -0.16),
        new THREE.Vector3(side * 0.145, 0.70, -0.155),
        new THREE.Vector3(side * 0.132, 0.50, -0.135),
      ]);
      g.add(mesh(new THREE.TubeGeometry(dr, 7, 0.048, 5, false), ink, { name:'scholarDrape' }));
    }
    // 袖口聚团 + 浅色袖口环（贴在袖管末端的实际位置，不再假设手在身后）
    const [hx, hy, hz] = A.pts[3];
    const clump = mesh(new THREE.SphereGeometry(0.058, 8, 7), ink, { name:'scholarClump' });
    clump.position.set(side * hx, hy, hz);
    clump.scale.set(1.25, 0.9, 0.85);
    g.add(clump);
    /* 手（肤色，2026-10-06 半写实）：自袖口聚团沿末段方向探出 ~5cm ——
       "袖 → 腕 → 指尖"三段读得出来。挂 g（与袖管同一坐标系，一起吃椭圆缩放，
       否则手会从袖口脱节）。⚠️ 不改 scholarClump 的名字/位置 —— attachWoodBucket
       按它找仕女的右手挂桶，探针也按它实测手位。 */
    const hDir = new THREE.Vector3(side * (hx - A.pts[2][0]), hy - A.pts[2][1], hz - A.pts[2][2]).normalize();
    const hand = mesh(new THREE.SphereGeometry(0.040, 8, 7), figSkinMat, { name:'scholarHand' });
    hand.position.set(side * hx, hy, hz).addScaledVector(hDir, 0.055);
    hand.scale.set(1.05, 0.72, 1.05);
    g.add(hand);
    const cuff = mesh(new THREE.TorusGeometry(0.040, 0.007, 5, 10), inkLight, { name:'scholarCuff' });
    cuff.position.set(side * hx, hy - 0.028, hz - 0.006);
    /* 袖口环的朝向：老姿态（负手/捧卷/持盏）用的是"绕 Y 转 90°"的固定写法（法线 = 局部 +x），
       那对**向前伸**的胳膊够用；但抬臂指天那条胳膊是**向上**伸的，同一个环就变成斜切手臂。
       所以带 cuffAxis 的姿态改由**前臂轴向**定姿（与坐姿 makeSeatedScholar 同一手法），
       老姿态逐字不动 —— 不去碰别的角色的既有观感。 */
    if (A.cuffAxis){
      const [qx, qy, qz] = A.pts[2];
      cuff.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1),
        new THREE.Vector3(side * (hx - qx), hy - qy, hz - qz).normalize());
    } else {
      cuff.rotation.y = Math.PI / 2;
      cuff.rotation.x = A.drape ? 0.4 : 1.2;
    }
    g.add(cuff);
  }
}

function buildScholarStole(g, lady){
  /* 披帛（仕女的标志物，2026-10-05）：一条窄帛绕过双肩、向腰侧垂落 —— 只在轮廓上添两道斜线，
     却是"这是位女子"最省成本的信号（文人直裰没有这一件）。用浅色 trim 做，压在袍色上读得出来。
     ⚠️ 曲线点必须**落在袍身椭球之外**：第一版点列按"贴着袍面"给，实测 (0.150,1.165,0.060)
     满足 (0.150/0.186)²+(0.060/0.133)²=0.85 < 1 ⇒ **整条埋在袍子里**，出图判读"没有披帛"。
     现在把 x/z 各外放 12%（贴着表面），管径 0.026→0.030。 */
  if (lady){
    /* ⚠️ 披帛要用**与交领/衣缘不同的色**：第一版也用 inkLight（与交领同为奶白），
       出图判读成"衣服的一部分"、认不出是一条帛带。改成一抹更亮的丝白 0xF2EDE4，
       压在丁香袍上就是一道清楚的斜带。 */
    const stoleMat = figSilk(0xF2EDE4, 0.72, { sheen: 0.7 });
    const stole = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.213, 1.185, 0.056),
      new THREE.Vector3(-0.062, 1.238, 0.110),
      new THREE.Vector3( 0.168, 1.165, 0.067),
      new THREE.Vector3( 0.244, 0.940, -0.022),
      new THREE.Vector3( 0.199, 0.760, -0.103),
    ]);
    g.add(mesh(new THREE.TubeGeometry(stole, 16, 0.030, 5, false), stoleMat, { name:'ladyStole' }));
  }
}

function buildScholarHead(root, hair, lady, headDown){
  const headG = new THREE.Group();
  headG.position.set(0, 1.445, 0.03);
  headG.rotation.x = headDown;
  /* 头球用脸贴图（2026-10-06 半写实）：一颗球 = 发型 + 脸（贴图里发区与 FIG_HAIR 同值，
     与下面的发髻/盘髻无缝衔接）。分段 14×11 → 16×13：脸窗 ±46° 需要 ~16 经段才不糊。 */
  headG.add(mesh(new THREE.SphereGeometry(0.078, 16, 13), figFaceMatA, { name:'scholarHead' }));
  /* 鼻梁（2026-10-21 绿框：鼻子只画在贴图上、几何是纯球 ⇒ 侧面没有鼻子=面具感）。
     小小一颗肤色 bump 压在画上去的鼻梁处（眼下脸面上），正面几乎看不见、
     侧面给出鼻梁剪影。r=16mm、仅凸出脸面 ~6mm（别做成鹰钩鼻）。 */
  const nose = mesh(new THREE.SphereGeometry(0.016, 10, 8), figSkinMat, { name:'scholarNose' });
  nose.scale.set(0.72, 1.05, 0.85); nose.position.set(0, -0.012, 0.070); headG.add(nose);
  /* 下颌（2026-10-16 B方案：老黄"脖子和脑袋明显不匹配，只能远看"）。
     病根：头是正球 + 颈是直杆，中间没有任何下巴过渡 ⇒ 棒棒糖。
     修法：颅顶保持 0.086（脸贴图 UV 按这个半径画的，不能动），下颌加一颗
     素肤色小椭球（前伸 2cm、托住下巴），与颈顶交叠 —— 球和杆之间有了"下巴"，
     侧面剪影从"球插杆"变成"颅+颌+颈"三段。素肤色不用脸贴图（小球上贴整张脸会糊）。 */
  /* ⚠️ 2026-10-20：下颌**加大并下沉**（0.062→0.068、y 缩放 0.78→0.86、位置 −0.042→−0.050）。
     病根：袍子的立领（半径 0.062）与脖子（半径 0.052）**几乎同粗** ⇒ 两者在剪影上
     连成一根柱 ⇒ 近景读作"长脖子"（外星感的一大来源）。
     把下巴这块肉补大一点、往下压一点，颈口就只剩 ~2.5cm 的一小截，
     剪影从"脑袋插在柱子上"变成"颅 + 颌 + 短颈"三段。 */
  /* ⚠️⚠️ 2026-10-20 午后修（老黄 09:06："人物的面部做得不好"）：下颌椭球**前突糊嘴**。
     实测：scale z 0.94 ⇒ 半深 0.064，加 z=0.026 前移，椭球前脸到 z≈0.090 —— 比头球
     脸面（z=0.086）还突出 4mm，且球心高度 y=−0.050 正是脸贴图嘴线区域 ⇒ 嘴被这颗
     素色球盖住。修法：**下沉 1.2cm + 后收 1.4cm + z 向压扁**（0.94→0.80）⇒ 前脸只到
     z≈0.066（脸面内 2cm），x/y 尺寸不动（短颈那次的加颌成果保住），嘴区让出来。 */
  const jaw = mesh(new THREE.SphereGeometry(0.068, 12, 10), figSkinMat, { name:'scholarJaw' });
  jaw.scale.set(0.80, 0.86, 0.80);
  jaw.position.set(0, -0.062, 0.012);
  headG.add(jaw);
  const knot = mesh(new THREE.SphereGeometry(0.030, 8, 7), hair, { name:'scholarKnot' });
  knot.position.set(0, 0.098, -0.020);
  knot.scale.set(1, 0.95, 1);
  headG.add(knot);
  /* 仕女的发髻（2026-10-05）：在小圆髻之上再加一圈**盘髻**（水平环）—— 头是俯拍机位里
     最容易被读到的部位，一圈盘髻在剪影上就与文人的单髻分开了（成本 1 个 torus）。 */
  if (lady){
    /* ⚠️ 发髻要**明显高出头球轮廓**、且形状是**圆头**的。
       三次实测的教训：① 环半径 0.034+管径 0.012 ⇒ 外缘 0.046 整个埋在头球（半径 0.086）里；
       ② 把小圆髻放大到 0.040，量 AABB 只比头顶高 1.5cm ⇒ 读作"一个黑球"；
       ③ 换成**圆柱**高髻 ⇒ 被读作"头顶一个小礼帽"（平顶）——形状不对。
       最终取"球体纵向拉长 1.5 倍"（半径 0.046、y=0.136 ⇒ 跨 0.067~0.205，高出头顶约 0.12m），
       再加底下那圈盘环 —— 圆头的髻 + 一圈盘，才是发髻。 */
    knot.geometry.dispose();
    knot.geometry = new THREE.SphereGeometry(0.046, 12, 9);
    knot.position.set(0, 0.136, -0.022);
    knot.scale.set(1, 1.5, 1);
    const coil = mesh(new THREE.TorusGeometry(0.046, 0.013, 5, 12), hair, { name:'ladyCoil' });
    coil.position.set(0, 0.088, -0.023);
    coil.rotation.x = Math.PI / 2;
    headG.add(coil);
  }
  /* 簪（第五轮根因：4mm 簪径在 1.5m 视距只有 2px，被抗锯齿吃掉 —— 不是变换问题）。
     加粗到 16mm（风格化簪）+ 两端簪头珠（0.02m，4~5px 可读），"常见机位一头可见"达标
     ⚠️ 2026-10-16 B方案二（老黄"发簪也是悬空的球"）：旧簪长 0.132、两端珠距头心
     0.10~0.13m —— 头球半径才 0.086，珠子整个浮在空气里。截短到 0.10、珠距 0.05，
     簪心沉到发髻中心，珠子贴着头发，远看杆被吃掉也只剩"贴发的两点"，不再是"飘着的两球"。 */
  const pinMat = new THREE.MeshStandardMaterial({ color:0xC9CDB8, roughness:0.6, metalness:0.0, envMapIntensity:0.5 });
  const pin = mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.100, 6), pinMat, { name:'scholarPin' });
  pin.rotation.order = 'ZYX';
  pin.rotation.set(0, 0.55, Math.PI / 2 + 0.14);   // 近水平（俯仰 8°），斜偏 30°
  pin.position.set(0, 0.088, -0.020);
  headG.add(pin);
  const pinAxis = new THREE.Vector3(-0.824, -0.122, 0.505);
  for (const e of [-1, 1]){
    const bead = mesh(new THREE.SphereGeometry(0.013, 7, 6), pinMat, { name:'scholarPinBead' });
    bead.position.set(pinAxis.x * 0.050 * e, 0.088 + pinAxis.y * 0.050 * e, -0.020 + pinAxis.z * 0.050 * e);
    headG.add(bead);
  }
  root.add(headG);            // ⚠️ 头挂 root（不挂 g）：不能跟着躯干的椭圆缩放一起被压扁
  /* 颈（肤色，2026-10-06 半写实）：填"立领顶(1.2875) → 头底(1.359)"之间那段透缝
     —— 原来袍口收在 1.31、头球下缘 1.359，中间是一条看得见的黑缝。
     圆柱 y 1.245~1.405：下端没入立领、上端没入头球，只露中段 ~7cm 的脖子。
     挂 root（不挂 g）：不被椭圆缩放压扁，与头球同一套截面语义。
     ⚠️⚠️ 2026-10-16 下端由 0.047 外扩到 **0.062**（老黄："马夫这个头和颈，太搞笑了"）。
     原来的圆柱是**等径细杆**（0.040→0.047，几乎不收分），从领口直挺挺伸到下巴 ⇒
     出图判读就是"一根棒棒糖"：球 + 杆 + 一条硬边。真人脖子是**上细下粗**、
     向斜方肌散开的，所以下端要给足外扩量（0.062 ≈ 领口内径 0.056 × 1.1），
     让它**在领口里就化开**、露出来的那一小段带上"往上收"的走势，而不是一根柱子。 */
  const neck = mesh(new THREE.CylinderGeometry(0.052, 0.062, 0.16, 10), figSkinMat, { name:'scholarNeck' });
  neck.position.y = 1.325;
  root.add(neck);
  // 呼吸相位 + 不参与合并（要每帧微动）
  /* ⚠️ 这三行必须挂 **root**（figures 里存的就是 root）：挂 g 的话
     ① 渲染循环读 `f.userData.robe.scale` 会 undefined 崩、
     ② `root.traverse` 改成 `g.traverse` 会漏掉挂在 root 上的头 →
        头/发髻/簪不是 noMerge，会被 mergeStatics 并进静态大网，人一动头就留在原地。 */
  return { headG, neck };
}

function addScholarScheduleProps(root, g, pose, inkLight, headG){
  /* 日程道具（第十四轮：人物随时间/天气切换举止 —— 用户要求）
     pose: 'read' 执卷读书 / 'tea' 端盏品茗 / 默认负手
     道具尺寸按 3~4m 视距定：盏/卷径 4~5cm 在实物比例下偏小，为可读性放大到
     最大边 ~18cm 且用 inkLight 浅玉色 + 微自发光，白天/傍晚都压得住背景 */
  if (pose === 'read'){
    /* 执卷读书：一卷浅色书卷横于胸前（长 0.46、径 0.05，算上把手在 3m 外约 8px）。
       ⚠️ z 必须 ≥ 0.20：袍身 y=1.04 处的前表面在 z=0.172（交领又外凸到 0.187），
       原来写 0.15 → 卷轴埋在胸口里，只露出半根"横杠"。手的位置（SLEEVE.read）与这里绑死，改一处必须同步。 */
    const vol = mesh(new THREE.CylinderGeometry(0.038, 0.038, 0.46, 8), inkLight, { name:'scholarScroll', cast:false });
    vol.rotation.z = Math.PI / 2;
    vol.position.set(0, 1.035, 0.205);
    g.add(vol);
    const knobL = mesh(new THREE.SphereGeometry(0.022, 6, 5), inkLight, { name:'scholarScrollKnob' });
    knobL.position.set(-0.25, 1.035, 0.205);
    g.add(knobL);
    const knobR = mesh(new THREE.SphereGeometry(0.022, 6, 5), inkLight, { name:'scholarScrollKnob' });
    knobR.position.set(0.25, 1.035, 0.205);
    g.add(knobR);
    headG.rotation.x = 0.42;                        // 低头读书
  } else if (pose === 'tea'){
    /* 端盏品茗：浅色茶盏（径 0.07）前举至胸前，面对池面（yaw 由调用方给定）。
       ⚠️ z 同样必须外移：原来盏在 0.12、拢手球前缘在 0.177 —— 盏**在手的后面**，
       门禁从正前方打射线首个命中是手，读作"端着空气"。盏要露在手前（SLEEVE.take 与这里绑死）。 */
    const cup = mesh(new THREE.CylinderGeometry(0.035, 0.027, 0.042, 8), inkLight, { name:'scholarCup', cast:false });
    cup.position.set(0.15, 0.960, 0.185);
    cup.rotation.z = 0.18;
    g.add(cup);
    const saucer = mesh(new THREE.CylinderGeometry(0.043, 0.043, 0.016, 8), inkLight, { name:'scholarSaucer', cast:false });
    saucer.position.set(0.15, 0.925, 0.185);
    g.add(saucer);
    const steam = mesh(new THREE.SphereGeometry(0.018, 5, 4), inkLight, { name:'scholarSteam', cast:false });
    steam.position.set(0.15, 1.030, 0.185);
    steam.scale.set(1, 1.6, 1);
    g.add(steam);
    headG.rotation.x = 0.18;                        // 微俯视盏
    root.rotation.z = 0.02;   // ⚠️ 挂 root：躯干层 g 上还有椭圆缩放，写在 g 上会变成"两层各歪一点"
  }
}

function installScholarMotionRig(root, g, headG, neck, pose){
  /* ══ 动作层（2026-10-21 · 人物 P0：不换模型，只给现有几何加"能动的地方"）════════
     现状：袖管/肘球/手是一堆直接 add 进躯干层 g 的网格，**没有肩肘枢轴** —— 想让它们动，
     只能照 makeGroomArm 的做法：把要动的部件收进一个**以关节为原点**的空组，子件的
     局部坐标减去关节位置。⚠️ 袖管是 TubeGeometry（顶点写在几何里、mesh.position 是 0），
     必须先平移**几何**再入组，否则一转身整条袖子绕原点甩出去（马夫那次踩过）。
     · figSpine：**脚底（y=0）**的枢轴，包住 躯干层 g + 头 + 颈 —— 作揖/前俯都绕它转。
       ⚠️ 枢轴必须在脚底、不能放髋（0.86）：人物只有裙摆没有腿，袍身是一根落地回转体，
       绕髋转 17° 会把下摆整个甩到身后 25cm、前缘离地 4cm（读作"人连着裙子一起翻倒"）。
       绕脚底转才是这个项目的既有口径（11-loop 的 leanX 前俯也是绕 root 原点）。
       rotation 恒为 0 ⇒ 子件位置逐字不变（枢轴在原点，没有任何位移）。
     · figArmR/L：肩点枢轴，只给 'read'（先生作揖）/ 'tea'（品茗举盏）建。
       ⚠️ **不能**给 'draw'（井边仕女）和 'pointDown'（马夫）建：attachWoodBucket /
       attachFeedBale 是按子件**局部 x 的正负**找手的；一进枢轴 x 就被平移掉了
       （右手 x=+0.15 → −0.03 变负号），木桶/草料会挂到另一只手上 —— 这种错不报错、只看图。 */
  const SPINE_H = 0;                            // 见上：站立人物的前俯绕**脚底**转
  const spine = new THREE.Group();
  spine.name = 'figSpine';
  spine.position.set(0, SPINE_H, 0);
  root.add(spine);
  g.position.y -= SPINE_H;
  headG.position.y -= SPINE_H;
  neck.position.y -= SPINE_H;
  spine.add(g); spine.add(headG); spine.add(neck);
  root.userData.spine = spine;
  root.userData.head = headG;
  root.userData.headBase = headG.rotation.x;     // 动作只加"偏移"，转头角度仍以姿势给的为准
  root.userData.arms = null;
  if (pose === 'read' || pose === 'tea'){
    const SHX = 0.180, SHY = 1.150, SHZ = 0.030;   // 肩 = 所有袖型的第 0 点（六个姿态同一个值）
    const CUP = { scholarCup: 1, scholarSaucer: 1, scholarSteam: 1 };
    const arms = { R: null, L: null };
    for (const side of [-1, 1]){
      const pv = new THREE.Group();
      pv.name = side > 0 ? 'figArmR' : 'figArmL';
      pv.position.set(side * SHX, SHY, SHZ);
      g.add(pv);
      const armPick = [];
      /* 先收集、后搬：three 的 add() 会把节点从 g.children 摘掉，边遍历边改会漏件 */
      for (const o of g.children.slice()){
        if (!o.isMesh) continue;
        const nm = o.name;
        let cx;
        if (nm === 'scholarSleeve'){
          o.geometry.computeBoundingBox();
          const bb = o.geometry.boundingBox;
          cx = (bb.min.x + bb.max.x) * 0.5;          // 袖管顶点在几何里 ⇒ 用包围盒判左右
        } else if (nm === 'scholarElbow' || nm === 'scholarClump' ||
                   nm === 'scholarHand' || nm === 'scholarCuff' || CUP[nm]){
          cx = o.position.x;
        } else continue;                              // 交领/腰带/后中缝等跨中线的件一律不动
        if (Math.abs(cx) < 0.02 || Math.sign(cx) !== side) continue;
        if (nm === 'scholarSleeve'){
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
    /* 杯/碟/热气都进了右肩枢轴（位置 x=0.15 ⇒ 判成 +x 侧）⇒ 举盏时它们跟手走。
       这里只留引用，逐帧给一点倾角 —— "举到嘴边"靠手腕的倾，不靠位移。 */
    const cupRig = [];
    for (const o of arms.R.children) if (CUP[o.name]) cupRig.push(o);
    root.userData.cup = cupRig.length ? cupRig : null;
  }
}

export function makeScholar({ x = 0, z = 0, y, yaw = 0, s = 1, pose = 'observe', skin = 'indigo',
                       lady = false, leanX = 0, headDown = 0.24 } = {}){
  const root = new THREE.Group();
  root.position.set(x, y === undefined ? groundHeight(x, z) : y, z);
  root.userData.baseY = root.position.y;     // 11-loop 的散步/站立分支据此恢复脚底高度
  root.rotation.order = 'YXZ';
  /* ⚠️⚠️ 必须 'YXZ'（**先偏航、后俯仰**）—— 与金刚鹦鹉那条同源：
     默认的 'XYZ' 里 rotation.x 是**最后**作用的、绕的是**世界横轴**，
     于是"前俯"会随朝向变成后仰/侧栽（实测：观鱼人 yaw=2.96、leanX=0.30 时，
     头相对脚底在**人体前向**上的投影是 **−0.391m**（后退），而不是 +0.45m）。
     成 'YXZ' 后俯仰绕人体自己的横轴，前俯才真的往前。
     ⚠️ 这条不改会影响所有角色的既有效果：rotation.x 为 0 的角色（绝大多数）
       两种序等价；只有散步者（rotation.x=0.05 + z 摆）与观鱼/仕女会变，都是变对。 */
  root.rotation.y = yaw;
  root.rotation.z = 0.03;                     // 重心微偏：负手的站姿不该是旗杆
  /* 前俯（观鱼人弯腰看水、仕女俯身汲水）：⚠️ **必须同时写进 userData** ——
     11-loop 的"非散步"分支每帧把 rotation.x 清零，只静态设在这里会被当场抹掉。
     那边已改成读 `f.userData.leanX`（同一个坑：改一处被另一处每帧覆盖）。 */
  root.rotation.x = leanX;
  root.userData.leanX = leanX;
  root.scale.setScalar(s);
  const g = new THREE.Group();                // 躯干层：只它吃椭圆截面缩放（头不跟着压扁）
  /* 仕女：整体收窄 10% —— 肩宽 2×0.186=0.37m 配 0.172m 的头是"肩 2.15 个头宽"的文人比例，
     女子要更窄才读得出；连下摆一起收，裙形更收束（本项目人物只有裙摆没有腿，
     轮廓就是全部信息）。 */
  g.scale.set(FIG_EW * (lady ? 0.90 : 1), 1, FIG_ED * (lady ? 0.90 : 1));
  root.add(g);
  const P = FIG_PALETTE[skin] || FIG_PALETTE.indigo;
  const ink      = figSilk(P.robe, 0.92);      // 袍身主色（原为墨蓝近黑单色 0x1A2233）
  const inkLight = figSilk(P.trim, 0.85, { sheen: 0.6 });      // 领边 / 袖口环 / 后中缝
  const hair     = figMat(FIG_HAIR, 0.90);    // 头与发髻：比袍身更暗，剪影才立得住
  const sashMat  = figSilk(P.sash, 0.88, { gold: true, sheen: 1.0 });      // 腰带
  /* 半写实（2026-10-06）：织纹挂接（白底乘色，color 不动 ⇒ 配色门禁零影响）；
     头球另用脸贴图材质（下方 headG 处），发发髻/簪仍用原材质（发色/玉色与贴图发区同值）。 */
  ink.map = figClothTexture('robe');       ink.needsUpdate = true;
  inkLight.map = figClothTexture('trim');  inkLight.needsUpdate = true;
  sashMat.map = figClothTexture('sash');   sashMat.needsUpdate = true;
  // 袍身：肩加宽、腰收窄（7.5 头身）；直裰 A 形剪影
  const robe = buildScholarRobe(g, ink, inkLight, sashMat);
  buildScholarSleeves(g, pose, ink, inkLight);
  buildScholarStole(g, lady);
  // 头 + 发髻 + 簪（低头回调 14°：20° 在俯拍机位读作"俯身"；观鱼/汲水要更低，由 headDown 给）
  const { headG, neck } = buildScholarHead(root, hair, lady, headDown);
  // 呼吸相位 + 不参与合并（要每帧微动）
  root.userData.breathPhase = jr() * TAU;
  root.userData.robe = robe;
  addScholarScheduleProps(root, g, pose, inkLight, headG);
  installScholarMotionRig(root, g, headG, neck, pose);
  root.traverse(o => { if (o.isMesh) o.userData.noMerge = true; });
  figures.push(root);
  return root;
}
