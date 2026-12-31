// 14-props: 园林陈设（物）—— 石桌石凳 / 古琴 / 盆景花几 / 缸 / 香炉 / 竹帘 / 文房 / 卷轴挂画
//            / 古井 / 花街铺地（后两件 = 2026-10-05「③ 景」批：低调、不抢构图的两件"有人住过"）
//
// 为什么单独一个模块：这十件与「建筑 / 植被 / 水体 / 地面」是并列的一类（陈设），
// 塞进 08-assemble 会让那个文件继续膨胀（已 2200 行）。本模块只导出**几何工厂**，
// 落点与摆放由 08 调 buildProps() 一次性完成 —— 与 04-buildings / 06-vegetation 同构。
//
// ⚠️ 三条本项目红线（新增静态物件时必须重申，2026-10-03 计划书 §D-5）：
//   ① **全局随机流守恒**：布局抖动一律走本模块**私有**种子流 `PR`（mulberry32），
//      绝不碰全局 rnd()/rr()/Math.random() —— 否则其后所有抽样整体前移、全园布局漂且不报错。
//   ② **layout-fingerprint 基线**：本批是普通 Mesh（会被 mergeStatics 并进静态大网），
//      不进指纹；但**若将来改成 InstancedMesh，必须 --update-baseline**。
//   ③ **天气/季节名单**：新材质若要在雪里变白/雨里变亮，必须 registerWeatherRoles 登记，
//      否则"写了加成也不生效"（竹竿 0.85 加成曾是死代码的先例）。
import { THREE, mergeGeometries } from '../vendor.js';
import { mesh, box } from './03-factory.js';
import { MAT, registerWeatherRoles, makeGoBoardTex } from './01-materials.js';
import { groundHeight } from './05-water.js';
import { mulberry32 } from './00-config.js';

/* 硬化批十六：私有抖动流 PR / jr（闭包）与 TAU3（原 L21–25）已随 ⑤～⑩ 的几何工厂搬去 14a-props-craft.js；jr 由下面原位门面 import 回来，仍是同一份 mulberry32(20261005) 流（PR 留在那边私有）。 */
import { jr, TAU3, PROP_CRAFT_HI, makeStoneTableGeos, makeGoBowlGeos, makeTeaSetGeos, makeWaterVatGeos } from './14a-props-craft.js';

/* ── 陈设专用材质 ──
   三件新材质都走 registerWeatherRoles 登记：陈设都在户外，
   雪要积在白瓷与青瓷上、雨要把它们打亮（否则"下雪时桌上那只茶壶还是干的"）。 */
MAT.porcelain = registerWeatherRoles(new THREE.MeshStandardMaterial({
  color: 0xE7ECE5, roughness: 0.24, metalness: 0.0, envMapIntensity: 0.95 }), { snow: 1, wet: 1 });
MAT.celadon   = registerWeatherRoles(new THREE.MeshStandardMaterial({
  color: 0x9DB49F, roughness: 0.30, metalness: 0.0, envMapIntensity: 0.90 }), { snow: 1, wet: 1 });
/* ⚠️ 缸体必须**单独一份**双面材质，不能就地改 MAT.celadon.side ——
   那是共享材质，改它会把全场的青瓷一起翻成双面（盆景盆/棋钵/茶具全中招）。
   缸的口沿往外翻、单面渲染时从缸内侧能看穿，所以这一份用 DoubleSide。 */
MAT.celadonVat = registerWeatherRoles(new THREE.MeshStandardMaterial({
  color: 0x93A996, roughness: 0.32, metalness: 0.0, envMapIntensity: 0.90,
  side: THREE.DoubleSide }), { snow: 1, wet: 1 });
/* 缸里那汪水：静止不动，所以不吃水面那套 Reflector（缸太小、反射没有收益），
   只给高 envMapIntensity 让它映天光 —— 低档位也有环境贴图，不会变黑。 */
MAT.vatWater  = new THREE.MeshStandardMaterial({
  color: 0x2C4A3E, roughness: 0.10, metalness: 0.0, envMapIntensity: 1.20 });
/* 竹帘材质 MAT.bambooBlind 定义在 01-materials.js。
   ⚠️ 它登在 12-env 的 SEASON_PRESENCE 表里，而那张表在 12-env 的**模块求值期**就抓材质，
   12-env 又先于本模块求值 ⇒ 定义写在这里会让建表那一刻抓到 undefined、竹帘的季节通道
   静默失效（春不挂/冬不撤，实测过）。凡是要登进那张表的材质，一律放 01-materials.js，
   理由与来龙去脉写在那边这三份的注释里。 */
/* 香炉/铜器：铜绿斑驳（金属度给足才读得出"铜"，但不能高到低档无反射时发黑 ——
   同 Macaw 的教训，0.55 是"有金属感又能被漫反射托住"的档）。 */
MAT.bronze    = registerWeatherRoles(new THREE.MeshStandardMaterial({
  color: 0x8A7048, roughness: 0.46, metalness: 0.55, envMapIntensity: 1.0 }), { snow: 1, wet: 1 });
/* 棋盘面：木纹 + 19 路棋路 + 九星，烘在一张小 canvas 上（512×490，1 个 draw call）。
   ⚠️ 原先这里刻意"不为此加贴图"（理由是 19 路在 15m 外读不出来）；2026-10-04 的近景
   复核推翻了它 —— 桌前的近景里棋盘就是一块光板，"这是一副棋"读不出来。补的是**贴图**
   而不是 38 根线条几何：线条要靠 0.003m 宽的 box 拼，近景会锯齿、还有共面 z-fighting 风险；
   一张贴图既干净又只多一个 draw call。棋盘是户外陈设，照旧登记天气角色。 */
MAT.goBoardFace = registerWeatherRoles(new THREE.MeshStandardMaterial({
  map: makeGoBoardTex(), roughness: 0.62, metalness: 0.0, envMapIntensity: 0.55 }), { snow: 1, wet: 1 });
/* 围棋子的两色（2026-10-22 · P2"坐着的动作"补的）：黑子取墨玉感（低粗糙 + 高一点的环境
   反射，近景才有一星高光）；白子不用纯白 —— 晴日直射下纯白会过曝成一片、和盘面木色糊在一起，
   给米白（0xE6DFCC）。子径 21mm（真实尺寸），在 0.9m 的近景里约 10px、在默认机位不到 2px，
   所以**只靠明度差**读出来就够了，不贴图。 */
MAT.goStoneBlack = registerWeatherRoles(new THREE.MeshStandardMaterial({
  color: 0x24272B, roughness: 0.34, metalness: 0.0, envMapIntensity: 0.75 }), { snow: 1, wet: 1 });
MAT.goStoneWhite = registerWeatherRoles(new THREE.MeshStandardMaterial({
  color: 0xE6DFCC, roughness: 0.30, metalness: 0.0, envMapIntensity: 0.60 }), { snow: 1, wet: 1 });

/* ── 古井 / 花街铺地的四份专用材质（2026-10-05 ·「③ 景」批）──
   一律**新建**而不是就地改共享材质（理由同上面 MAT.celadonVat 那条注释：改 MAT.stone
   会把石桌/香炉座/缸纹带一起改掉），四份全部 registerWeatherRoles 登记 ——
   井台井圈是石头、铺装是铺地，雨里该亮、雪里该白（铁律 3）。
   用量都很小（各 1~2 个网格），代价是个位数 draw call。 */
/* 井圈石：青石（比 MAT.stone 冷、比 stoneDark 略偏绿），刻意压暗一点 ——
   井是"看不必看、余光里有"的东西，不该比旁边的石桌更亮。 */
MAT.wellStone = registerWeatherRoles(new THREE.MeshStandardMaterial({
  color: 0x87897F, roughness: 0.92, metalness: 0.03, envMapIntensity: 0.45 }), { snow: 1, wet: 1 });
/* 花街铺地的底灰：卵石之间的灰浆。**必须比卵石暗**，暗了才读得出"一粒粒嵌在灰里"；
   底灰与卵石同明度时，整条铺地在近景里就是一块带麻点的平板。 */
MAT.paveBed = registerWeatherRoles(new THREE.MeshStandardMaterial({
  color: 0x5E6058, roughness: 0.96, metalness: 0.02, envMapIntensity: 0.35 }), { snow: 1, wet: 1 });
/* 卵石两色（暖 / 冷）—— 花街的"拼花"全靠这两色交替，各占一个材质桶。 */
MAT.pebbleWarm = registerWeatherRoles(new THREE.MeshStandardMaterial({
  color: 0xB8AE9A, roughness: 0.80, metalness: 0.02, envMapIntensity: 0.45 }), { snow: 1, wet: 1 });
MAT.pebbleCool = registerWeatherRoles(new THREE.MeshStandardMaterial({
  color: 0x7E847C, roughness: 0.80, metalness: 0.02, envMapIntensity: 0.45 }), { snow: 1, wet: 1 });

/* ══════════════════════════════════════════════════════════════
   ① 石桌 + 石凳 + 棋盘 + 茶具
   ══════════════════════════════════════════════════════════════
   尺寸按真实江南园林石桌推：桌面径 1.24m、高 0.72m（坐面 0.42m，凳面到桌面 0.30m）。
   ⚠️ 全套用**同一批材质**（MAT.stone / stoneDark / woodDark / porcelain）
   ⇒ mergeStatics 会把它们并进那几个材质桶，只增加个位数 draw call。 */
/* 四张石凳的**坐面世界落位**（由 makeStoneTableSet 填），供 08 的坐姿人物精确落座。
   ⚠️ 必须在函数**里面**记，不能在 08 里按"45°/225° × r=1.02"重算 —— 下面那两行 jr 抖动
   （±0.07rad / ±0.04m）会让重算的位置与真凳子差到 7cm，近景里就是"人坐在凳子边沿外"。
   每项 yaw = "面朝桌心"的朝向（人物正面约定为 +z，与 08 的 makeScholar 一致）。 */
export const SEAT_SPOTS = [];
/* 石凳的坐面世界落位（琴凳另见 QIN_SEAT）。坐面高 = STOOL_PROF 的顶面 0.452，
   与 08 里坐姿人物的 SEAT_H 是**同一个数**：改轮廓必须同步改 SEAT_H。 */
export const QIN_SEAT = [];

/* ── 低案抚琴（P2 第二件动作：跪坐弹琴）──────────────────────────────────────
   为什么另起一套而不是把水榭那套琴案压低：水榭那套是**坐凳**用的（桌面 0.72、
   配 0.452 的鼓凳），而 GLB 人物现在能可靠做出来的坐姿是**跪坐**（research/
   characters/README.md §12.2）。跪坐的髋高只有 0.46，0.72 的桌面顶在胸口上，
   手够不到弦。低案的桌面按"跪坐时弦在腰腹高度"配 0.36。
   ⚠️ 桌面/坐位/抬肘幅度是**一组**数：改一个就要重量"手到弦"的距离（见
      outputs/_diag/actor-qin.mjs 的量法与实测值），别只改桌子。 */
const QIN_LOW = {
  /* 2026-10-25：从「堂前月台东次间 (8.0,−7.78)」搬进**水榭** —— 老黄要求抚琴人坐在右侧
     凉亭里，并替代原来看凉亭那套「高琴案 + 鼓凳 + 低模人」。坐标直接沿用那套琴案的实测点
     (13.4,8.2)（台基顶面 0.62、不在池域内）。
     2026-10-26：朝向转至桥/池（-2.20rad 西南，面桥），原 π/2 面东与“临水”不符，特改。
     ⚠️ 换位置**不改桌面高与坐位关系**：桌面 0.36、坐位后撤 0.42 是"跪坐时手能落到弦上"
     反解出来的一组数，挪位置不用重解；改 top / seatBack 才要重跑 actor-qin 那一套探测。 */
  x: 13.4, z: 8.2, y: 0.62, yaw: -2.20,
  top: 0.36,        // 桌面高（相对台面）
  seatBack: 0.42,   // 坐位中心在桌面中心**身后**多远（局部 −z；反解见 actor-qin.mjs）
  seatOut: 0.0,     // 坐位的左右偏移（0 = 与琴心对齐；弹琴是两手分开、人不偏）
};
/* 跪坐位（供 16-actors 直接用；与桌子同源，不另写一份坐标）。 */
export const QIN_LOW_SEAT = {
  x: +(QIN_LOW.x - QIN_LOW.seatBack * Math.sin(QIN_LOW.yaw) + QIN_LOW.seatOut * Math.cos(QIN_LOW.yaw)).toFixed(4),
  z: +(QIN_LOW.z - QIN_LOW.seatBack * Math.cos(QIN_LOW.yaw) - QIN_LOW.seatOut * Math.sin(QIN_LOW.yaw)).toFixed(4),
  y: QIN_LOW.y,
  yaw: +QIN_LOW.yaw.toFixed(4),
};

/* ── 棋子（棋钵）的**降水门控**（2026-10-06 · 老黄反馈第 3 条前半）───────────────
   老黄："狂风暴雨场景象棋是不是应该收起来而不是放桌上淋雨"。
   口径**与 12-env 里大雁落地那条判据（fowlGrounded）逐字一致**：
     (ENV.cur.rainAmount || 0) > 0.5 || (ENV.cur.snowAmount || 0) > 0.5  ⇒ 收起。
   为什么按**参数**而不是天气名：小雨/薄雾照旧摆在桌上（"下着雨还在下棋"本来就是园林里
   常见的一幕），只有暴雨/大雪这一档才收 —— 与大雁"小雨照飞、暴雨落地"是同一条取舍；
   而且雨量是滑杆上的连续量，按名字判会在"暴雨→小雪"的过渡里闪。
   ⚠️ 为什么不用 registerWeatherRoles：那张登记表管的是**材质**的积雪/打湿两个角色
      （snow / wet 两个数），它根本没有"显隐"通道。显隐在项目里有两条路：
      ① 12f-season 的 SEASON_PRESENCE —— 那张表的键全部来自 ENV.cur 的**季节**量，
         没有雨雪键，硬塞进去等于改别人的表；
      ② 自己每帧重申 —— 取这条。
   ⚠️ 调用点在 **08 的 updateWatchers**（每帧入口，ENV 就在它手边）：14-props **不能**
      import 12-env 去读 ENV —— 12-env → 12f-season → 08 → 14-props，反向 import 会让
      这条链成环（项目在 01/12f 的文件头都记着同一类事故）。
   ⚠️ 必须**每帧**重申而不是切换时设一次：applyPresence 的注释里记着那条教训（别处的
      旁路 pass 会保存/还原 visible），而且雨量本来就是逐帧变的连续量，门就该每帧跟一次。
   ⚠️ 本组几何里"棋子"= 两只**棋钵** + 盘面上**已下的子**（2026-10-22 起：
      黑/白各一个合并网格，见 makeStoneTableSet 里"一局中盘"那段）。
      所以"收起棋子"= 收两只钵 + 两批子；**棋盘按老黄"不是棋盘"保留**（桌面还是那张棋局）。
      石桌/石凳一件都不动。 */
export const GO_PIECE_MESHES = [];
export function setGoPiecesVisible(on){
  for (const m of GO_PIECE_MESHES) if (m.visible !== on) m.visible = on;
}
/* 鼓凳轮廓（石桌四张 + 水榭琴凳共用一份）——顶面 y = 0.452。
   ⚠️ LatheGeometry 是一张**开口的旋转壳**：轮廓首尾必须落到轴心（r=0）才能封底/封顶。
   第一版轮廓从 r=0.145 起到 r=0.212 止，上下都是敞口 —— 从上方看进去，单面材质的背面
   被剔除，直接穿透到草地，凳面就成了"黑窟窿"，四张凳子读成一排白碗（2026-10-04 出图复核）。 */
const STOOL_PROF = [
  [0.000, 0.000], [0.145, 0.000], [0.200, 0.030], [0.222, 0.115], [0.228, 0.210],
  [0.221, 0.310], [0.204, 0.385], [0.196, 0.425], [0.212, 0.445],
  [0.150, 0.452], [0.000, 0.452],
].map(([r, h]) => new THREE.Vector2(r, h));
export function makeStoneTableSet(x, z, yaw = 0, baseY){
  const g = new THREE.Group();
  /* 默认仍按地形落地（草坪/月台以外的调用不受影响）；
     搬进水榭这类"浮在地形上的台基"时必须显式给台面高，否则整桌会沉到台基下面。 */
  const y = baseY === undefined ? groundHeight(x, z) : baseY;
  g.position.set(x, y, z);
  g.rotation.y = yaw;

  /* 桌：柱础 → 柱身 → 桌面（批次七车削束腰石桌；逃生口 ?propcraft=legacy 退回简模） */
  if (PROP_CRAFT_HI){
    const tg = makeStoneTableGeos();
    g.add(mesh(tg.base, MAT.stoneDark, { name:'propTableBase' }));
    g.add(mesh(tg.ped, MAT.stone, { name:'propTablePed' }));
    g.add(mesh(tg.top, MAT.stone, { name:'propTableTop' }));
    g.add(mesh(tg.apron, MAT.stoneDark, { name:'propTableEdge', cast:false }));
  } else {
    const base = mesh(new THREE.CylinderGeometry(0.30, 0.40, 0.12, 16), MAT.stoneDark, { name:'propTableBase' });
    base.position.y = 0.06; g.add(base);
    const ped = mesh(new THREE.CylinderGeometry(0.15, 0.21, 0.50, 14), MAT.stone, { name:'propTablePed' });
    ped.position.y = 0.37; g.add(ped);
    const top = mesh(new THREE.CylinderGeometry(0.62, 0.58, 0.10, 28), MAT.stone, { name:'propTableTop' });
    top.position.y = 0.67; g.add(top);
    const topEdge = mesh(new THREE.CylinderGeometry(0.64, 0.64, 0.035, 28), MAT.stoneDark, { name:'propTableEdge', cast:false });
    topEdge.position.y = 0.63; g.add(topEdge);
  }

  /* 四张**鼓凳**：方位给 45° 起手 + 逐张微抖（真实园林的凳子不会摆成正南北）。
     ⚠️ 形状必须是"鼓腹"而不是直筒 —— 直筒 + 顶板 + 底板在近景里读成"柱础"而不是凳子
     （2026-10-04 复核）。鼓凳的两个识别特征：① 腰腹外鼓、上下收口；② 腰间一圈鼓钉。 */
  const stoolGeo = new THREE.LatheGeometry(STOOL_PROF, PROP_CRAFT_HI ? 28 : 20);   // 四张共用一份几何（轮廓见模块级 STOOL_PROF）
  const nailGeo  = new THREE.SphereGeometry(0.024, PROP_CRAFT_HI ? 12 : 8, PROP_CRAFT_HI ? 8 : 6);
  for (let i = 0; i < 4; i++){
    const a = Math.PI / 4 + i * Math.PI / 2 + jr(0.07);
    /* 0 / 2 号是**对弈那两位**的凳子（08-assemble 与 16-actors 都取这一对）：拉到 0.88。
       原值 1.02 时凳心离桌心 1.02、离盘心 1.09，而人坐着肩→指尖只有 ~0.65m
       ⇒ 手够不到盘面（actor-go-solve 实测差 0.10m，人只能俯身趴桌）。
       0.88 时凳外缘 0.65 仍在桌面（半径 0.62）之外 3cm，不会插进桌腿。
       另两张凳子维持 1.02 —— 那两位不是对弈者，"玩家把凳子拉近桌"本来就该只有两张。
       ⚠️ jr(0.04) 的**调用次数与顺序一个字都没动**（铁律 1），只是基数改了。 */
    const r = (i === 0 || i === 2 ? 0.88 : 1.02) + jr(0.04);
    const sx = Math.cos(a) * r, sz = Math.sin(a) * r;
    const st = mesh(stoolGeo, MAT.stone, { name:'propStool' });
    st.position.set(sx, 0, sz); g.add(st);
    /* 记下这张凳子的坐面世界落位（含上面的抖动）—— 见文件上方 SEAT_SPOTS 的说明。
       映射：点 (sx,sz) 经 rotation.y=yaw ⇒ 世界偏移 (sx·cy+sz·sy, −sx·sy+sz·cy)；
       朝向取"凳子→桌心"（局部 (−cos a, −sin a)）旋转到世界。 */
    {
      const cy = Math.cos(yaw), sy = Math.sin(yaw);
      const fdx = (-Math.cos(a)) * cy + (-Math.sin(a)) * sy;
      const fdz = -(-Math.cos(a)) * sy + (-Math.sin(a)) * cy;
      SEAT_SPOTS.push({ x: +(x + sx * cy + sz * sy).toFixed(4),
                        z: +(z - sx * sy + sz * cy).toFixed(4),
                        y: +y.toFixed(4),
                        yaw: +Math.atan2(fdx, fdz).toFixed(4) });
    }
    /* 鼓钉：腰腹最鼓处（h 0.215、r 0.228）一圈 8 颗小圆钮。
       用小球而不是扁圆盘 —— 盘要按径向定向（圆柱轴从 +Y 转到水平要多绕两道），
       小球不用定向、近景同样是"一粒粒"，省下的复杂度换不到观感。 */
    for (let k = 0; k < 8; k++){
      const na = k * (Math.PI / 4) + 0.19;
      const nail = mesh(nailGeo, MAT.stoneDark, { name:'propStoolNail', cast:false });
      nail.position.set(sx + Math.cos(na) * 0.222, 0.215, sz + Math.sin(na) * 0.222);
      g.add(nail);
    }
  }

  /* 棋盘（围棋 19 路）：木胎 + 盘面（19 路棋路 + 九星烘在贴图上）。
     ⚠️ 盘面贴图取代了原先那块"浅色木片"—— 光板在近景里读不出"这是一副棋"
     （2026-10-04 复核推翻了本节原先"不许为此加贴图"的取舍，理由见 01-materials
     的 makeGoBoardTex 注释：线条几何会锯齿 + 共面 z-fighting，贴图更干净）。 */
  const bd = mesh(box(0.46, 0.040, 0.44), MAT.woodDark, { name:'propGoBoard', cast:false });
  bd.position.set(-0.14, 0.740, 0.02);
  bd.rotation.y = 0.12;
  g.add(bd);
  const bdFace = mesh(box(0.43, 0.006, 0.41), MAT.goBoardFace, { name:'propGoBoardFace', cast:false });
  bdFace.position.set(-0.14, 0.763, 0.02);
  bdFace.rotation.y = 0.12;
  g.add(bdFace);

  /* 两只棋钵：⚠️ 必须挪到棋盘**右侧的桌面**上 —— 原先摆在 (0.10,0.22)/(0.04,0.08)，
     那两个点落在棋盘占地内（盘面 x∈[−0.35,0.09]），钵底 0.726~0.788 正穿过盘面
     y 0.760~0.766，近景里就是"棋钵扎在棋盘里"。桌面半径 0.62 ⇒ 右侧 x 0.09~0.62 全空。
     ⚠️⚠️ 必须 `noMerge`（2026-10-06 · 老黄第 3 条前半"狂风暴雨里象棋该收起来"）：
     mergeStatics 会把它们并进 MAT.celadon 的静态大网 —— 网格从组里被搬走、名字与引用一起
     丢掉 ⇒ 之后**再也开关不了**，而且不报错、状态全对（竹帘条 / 手持木桶同一类坑）。
     noMerge 的代价是 2 个 draw call，换"雨里真的能把棋子收起来"。 */
  /* 2026-10-27：两只钵原来都在棋盘**远侧** —— 等于两个人的棋子盒都放在 go1 手边，
     go2 想"伸手探钵"够不到。改成一人一只：go1 那只留在远侧，go2 那只放到**他左手指尖**
     正下方（反解结果 世界 (6.556,−5.74) ⇒ 桌面局部 (−0.514,−0.010)，钵心半径 0.514 < 桌面 0.60）。
     2026-10-28（老黄："下棋的时候盒子盖应该是打开状态的"）：钵口给一圈深色内腔 +
     盖子取下来**斜搁在钵边** —— 盖着的钵读作"封着口的罐子"，不像棋盒。
     盖子一律搁在**棋盘外侧**（远侧那只往 +x 搁、近侧那只往 −x 搁），都不与棋盘互穿；
     盖/内腔也进 GO_PIECE_MESHES —— 暴雨收棋时一起消失，不然"子收了盖还开着"。 */
  goBowlSet(g);   // 批五十九：原 L246–265（20 行 for 循环）原样抽去同文件私有 goBowlSet(g)

  /* ── 棋子：19 路盘面上的一局**中盘**（黑 25 / 白 21），每颗都压在交叉点上 ─────────
     ⚠️ 落位不能按"盘宽 ÷ 19"估 —— 盘面贴图（01b 的 makeGoBoardTex）边距是**整幅的 1/22**、
        18 道间隔等分内区；盘面是 box(0.43, 0.006, 0.41)，BoxGeometry 顶面
        uv.x = (x + w/2)/w、uv.y = 1 − (z + h/2)/h，而纹理默认 flipY ⇒ 画布第 k 道线落在
        盘面局部 x = ((1/22) + k·(20/22)/18 − 0.5)·0.43、z = 同一系数·0.41。
        按"板宽/19"算会大 10%，四个盘角偏出近 4cm（≈ 两个子宽），子就骑到线外了。
     ⚠️ 成团而不是均匀撒：均匀随机撒点读作"一把子洒在盘上"，只有**成团 + 留空**才像在下棋。
     ⚠️ 抖动走**独立私有流** mulberry32(20261022)：不能借上面的 PR —— 那会把 PR 后面所有抽取
        （凳子方位、茶具错位…）整体前移，四张凳子一挪，两位对弈者就坐歪了（铁律 1）。
     ⚠️ noMerge + 进 GO_PIECE_MESHES（与棋钵同理）：`setGoPiecesVisible` 要在暴雨/大雪里
        把整副棋收掉；并进 mergedStatic 之后连引用都没有了、再也关不掉。代价 2 个 draw call。 */
  goStoneSet(g);   // 批五十九：原 L278–331（54 行棋子中盘块）原样抽去同文件私有 goStoneSet(g)

  /* 茶具：一壶两盏（青白瓷）。棋盘占 x∈[−0.37,0.09]、z∈[−0.20,0.24]，棋钵占 x≈0.23~0.41；
     所以茶具整体摆到棋盘**外侧的前缘空位**（z < −0.20），与棋盘/棋钵都不互穿。
     桌面面高 0.72 ⇒ 壶心 0.790、盏心 0.752（骑在盏托 0.724 上）。
     2026-10-28（老黄："为啥两个杯子都在一个人这边"）：第二盏从壶边挪到**对面棋手那侧**
     （局部 (0.42,−0.30)：r=0.516<桌面 0.60、距棋钵 (0.34,0.10) 0.41m，互不穿插），
     壶留在中缝偏 go2 侧 —— 两人各有一盏。 */
  teaSetOnTable(g);   // 批五十九：原 L339–353（15 行茶具）原样抽去同文件私有 teaSetOnTable(g)
  return g;
}

/* 批五十九：石桌棋具/茶具三件（原 makeStoneTableSet 内联的三段，保持原缩进逐行搬出，逐令牌未改）：
   ① goBowlSet —— 两只青瓷棋钵（钵体 + 内腔 + 斜搁的盖），三件都 noMerge 并进 GO_PIECE_MESHES（暴雨收棋要能一起关掉）；
   ② goStoneSet —— 19 路盘面上一局中盘（黑 25 / 白 21）：GROUPS/OFF 成团落位，抖动只走独立私有流 mulberry32(20261022)，两色各并一个 noMerge 网格；
   ③ teaSetOnTable —— 一壶两盏 + 盏托（青白瓷，摆在棋盘外侧前缘空位）。
   共用形参 g（makeStoneTableSet 的桌组）与模块级 GO_PIECE_MESHES / MAT / mesh / mergeGeometries / mulberry32 / THREE，不读桌子其余局部量。 */
function goBowlSet(g){
  const bg = PROP_CRAFT_HI ? makeGoBowlGeos() : null;
  const bowlGeo = bg ? bg.bowl : new THREE.CylinderGeometry(0.072, 0.060, 0.062, 14);
  const innerGeo = new THREE.CylinderGeometry(0.058, 0.058, 0.004, PROP_CRAFT_HI ? 24 : 14);
  const lidGeo = bg ? bg.lid : new THREE.CylinderGeometry(0.075, 0.075, 0.014, 14);
  for (const [bx, bz, lx, lz] of [[0.34, 0.10, 0.16, 0.24], [-0.514, -0.010, -0.15, -0.10]]){
    const bowl = mesh(bowlGeo, MAT.celadon, { name:'propGoBowl', cast:false });
    bowl.position.set(bx, 0.751, bz); bowl.userData.noMerge = true; g.add(bowl); GO_PIECE_MESHES.push(bowl);
    const inner = mesh(innerGeo, MAT.woodDark, { name:'propGoBowlInner', cast:false });
    inner.position.set(bx, 0.779, bz); inner.userData.noMerge = true; g.add(inner); GO_PIECE_MESHES.push(inner);
    const lid = mesh(lidGeo, MAT.celadon, { name:'propGoBowlLid', cast:false });
    lid.position.set(bx + lx, 0.784, bz + lz); lid.rotation.set(0.30, 0.5, 1.15);
    lid.userData.noMerge = true; g.add(lid); GO_PIECE_MESHES.push(lid);
  }
}
function goStoneSet(g){
  {
    const BX = -0.14, BZ = 0.02, BYAW = 0.12, BTOP = 0.766;   // 与上面 bd / bdFace 同一组数
    const line = (k) => (1 / 22 + (k / 18) * (20 / 22) - 0.5); // 第 k 路在盘面上的归一化坐标
    const gs = mulberry32(20261022);
    const gu = (a, b) => a + gs() * (b - a);
    const taken = new Set();
    const stones = { b: [], w: [] };
    /* 五处成团 + 两处引征：四角挂角、中腹缠斗。偏置表让每团有厚有薄（不摆成方块）。 */
    const GROUPS = [
      ['b', 3, 3, 5], ['w', 5, 4, 4],        // 角部挂角
      ['b', 15, 4, 4], ['w', 14, 6, 5],      // 另一角定式
      ['b', 9, 10, 6], ['w', 10, 11, 5],     // 中腹缠斗
      ['w', 4, 15, 4], ['b', 6, 14, 3],      // 边上一带
      ['w', 15, 15, 3], ['b', 16, 13, 4],
      ['w', 8, 6, 3], ['b', 11, 7, 3],       // 两处引征
    ];
    const OFF = [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1],
      [2, 0], [-2, 0], [0, 2], [0, -2], [2, 1], [-2, -1], [1, 2], [-1, -2]];
    for (const [col, ci, cj, n] of GROUPS){
      let placed = 0;
      for (let tries = 0; tries < 90 && placed < n; tries++){
        const o = OFF[Math.min(OFF.length - 1, (gu(0, OFF.length) | 0))];
        const i = Math.max(0, Math.min(18, ci + o[0]));
        const j = Math.max(0, Math.min(18, cj + o[1]));
        const key = i * 19 + j;
        if (taken.has(key)) continue;
        taken.add(key); placed++;
        stones[col].push([i, j]);
      }
    }
    /* 子：真实尺寸（直径 21mm / 厚 5mm）。10 段够圆 —— 再细分在 3m 外看不出，
       只是白烧顶点。两色各合并成**一个**网格（每个 draw call 一批子）。 */
    const stoneGeo = new THREE.CylinderGeometry(0.0096, 0.0105, 0.005, 10);
    const cy = Math.cos(BYAW), sy = Math.sin(BYAW);
    for (const col of ['b', 'w']){
      const parts = [];
      for (const [i, j] of stones[col]){
        const lx = line(i) * 0.43, lz = line(j) * 0.41;
        const p = stoneGeo.clone();
        /* 盘面自身的 yaw 0.12：世界偏移 (x·cos + z·sin, −x·sin + z·cos) —— 与 SEAT_SPOTS 同一套映射 */
        p.translate(BX + lx * cy + lz * sy, BTOP + 0.0021, BZ - lx * sy + lz * cy);
        parts.push(p);
      }
      if (!parts.length) continue;
      const m = mesh(mergeGeometries(parts, false),
        col === 'b' ? MAT.goStoneBlack : MAT.goStoneWhite,
        { name: col === 'b' ? 'propGoStoneB' : 'propGoStoneW', cast: false });
      m.userData.noMerge = true;
      g.add(m);
      GO_PIECE_MESHES.push(m);
      for (const p of parts) p.dispose();      // 已经并进新几何，克隆件可以回收
    }
    stoneGeo.dispose();
  }
}
function teaSetOnTable(g){
  if (PROP_CRAFT_HI){
    const ts = makeTeaSetGeos();
    const pot = mesh(ts.pot, MAT.porcelain, { name:'propTeapot', cast:false });
    /* 移至两茶杯之间空茶席 (0.18, -0.39)，避开对弈人物右前臂/袖筒（距杯/盘/沿均有 6–18cm 净空） */
    pot.position.set(0.18, 0.790, -0.39); g.add(pot);
    for (const [cx, cz] of [[-0.06, -0.44], [0.42, -0.30]]){
      const cup = mesh(ts.cup, MAT.porcelain, { name:'propTeaCup', cast:false });
      cup.position.set(cx, 0.752, cz); g.add(cup);
      const saucer = mesh(ts.saucer, MAT.porcelain, { name:'propTeaSaucer', cast:false });
      saucer.position.set(cx, 0.724, cz); g.add(saucer);
    }
    return;
  }
  const pot = mesh(new THREE.SphereGeometry(0.085, 14, 10), MAT.porcelain, { name:'propTeapot', cast:false });
  pot.scale.set(1.0, 0.82, 1.0);
  pot.position.set(-0.30, 0.790, -0.34); g.add(pot);
  const lid = mesh(new THREE.CylinderGeometry(0.026, 0.030, 0.020, 10), MAT.porcelain, { name:'propTeapotLid', cast:false });
  lid.position.set(-0.30, 0.860, -0.34); g.add(lid);
  const spout = mesh(new THREE.CylinderGeometry(0.013, 0.020, 0.10, 8), MAT.porcelain, { name:'propTeapotSpout', cast:false });
  spout.position.set(-0.385, 0.812, -0.34);
  spout.rotation.z = Math.PI / 2 - 0.42;
  g.add(spout);
  for (const [cx, cz] of [[-0.06, -0.44], [0.42, -0.30]]){
    const cup = mesh(new THREE.CylinderGeometry(0.043, 0.032, 0.048, 12), MAT.porcelain, { name:'propTeaCup', cast:false });
    cup.position.set(cx, 0.752, cz); g.add(cup);
    const saucer = mesh(new THREE.CylinderGeometry(0.058, 0.052, 0.008, 12), MAT.porcelain, { name:'propTeaSaucer', cast:false });
    saucer.position.set(cx, 0.724, cz); g.add(saucer);
  }
}

/* ══════════════════════════════════════════════════════════════
   ② 古琴 + 琴桌（水榭内，临水抚琴）
   ══════════════════════════════════════════════════════════════
   ⚠️ 落点 y 必须**显式给**（水榭台基顶面），不吃 groundHeight —— 台基是浮在地形上的
   独立网格，走地形公式会陷进去 0.62m（2026-10-04 品茗的人踩过这个坑，见 08 的
   PAV_FLOOR_Y 注释）。所以本函数第二组参数收 y。 */
/* 古琴本身（桌面以上那部分）：通长 1.22m、额宽 0.20 尾宽 0.14、厚 0.055。
   做成"尾端收窄"的两截，不是一块方板 —— 收窄是琴最好认的剪影特征（远看就是个束腰长条）。
   topY = 桌面标高，其余尺寸全部相对它；两处琴案（水榭高案 / 堂前低案）共用这一份。 */
function addQinModel(g, topY){
  const body = mesh(box(0.86, 0.055, 0.20), MAT.woodDark, { name:'propQinBody' });
  body.position.set(-0.18, topY + 0.028, 0); g.add(body);
  const tail = mesh(box(0.36, 0.052, 0.15), MAT.woodDark, { name:'propQinTail' });
  tail.position.set(0.43, topY + 0.0265, 0); g.add(tail);
  /* 岳山/龙龈（两端承弦的木条）+ 七弦。弦在 15m 外不足 1px，但近景特写要能读出"弦"。 */
  const yue = mesh(box(0.030, 0.020, 0.20), MAT.wood, { name:'propQinYue', cast:false });
  yue.position.set(-0.575, topY + 0.065, 0); g.add(yue);
  const yin = mesh(box(0.030, 0.018, 0.15), MAT.wood, { name:'propQinYin', cast:false });
  yin.position.set(0.588, topY + 0.062, 0); g.add(yin);
  for (let i = 0; i < 7; i++){
    const s = mesh(box(1.16, 0.004, 0.004), MAT.porcelain, { name:'propQinString', cast:false });
    s.position.set(0.006, topY + 0.0705, -0.072 + i * 0.024);
    g.add(s);
  }
}

export function makeQinSet(x, z, y, yaw = 0){
  const g = new THREE.Group();
  g.position.set(x, y, z);
  g.rotation.y = yaw;

  /* 琴桌：条案式（面板 + 四腿 + 前后枨）。桌面高 **0.72**（台基面以上）——
     ⚠️ 2026-10-05 从 0.62 抬到 0.72：0.62 是照"站在桌前"配的，而抚琴**必须坐着**，
     坐姿的大腿顶面在 0.598（见 08 makeSeatedScholar），而 0.62 桌面下沿只有 0.55
     ⇒ 膝盖整个穿进桌面里。0.72 与石桌同高、也是正常书案高度（椅面 0.45 配桌面 0.72），
     改后桌面下沿 0.65、离大腿顶 0.052。**08 里抚琴的手位按 0.7905 的弦高算，必须同步。** */
  const top = mesh(box(1.42, 0.070, 0.46), MAT.wood, { name:'propQinTableTop' });
  top.position.y = 0.685; g.add(top);
  const topEdge = mesh(box(1.46, 0.022, 0.50), MAT.woodDark, { name:'propQinTableEdge', cast:false });
  topEdge.position.y = 0.648; g.add(topEdge);
  for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]){
    const leg = mesh(box(0.058, 0.650, 0.058), MAT.wood, { name:'propQinTableLeg' });
    leg.position.set(sx * 0.62, 0.325, sz * 0.16); g.add(leg);
  }
  for (const sz of [-1, 1]){
    const st = mesh(box(1.20, 0.045, 0.045), MAT.wood, { name:'propQinTableStretcher', cast:false });
    st.position.set(0, 0.26, sz * 0.16); g.add(st);
  }

  /* 古琴（几何在 addQinModel 里，两处琴案共用；0.72 是这张桌的桌面标高） */
  addQinModel(g, 0.72);
  /* 琴凳（2026-10-05 补）：抚琴必须**坐**着，而琴桌原来只有桌、没有座。
     用与石桌四张**同一个鼓凳轮廓**做，摆在琴桌的 +z 侧（本组 yaw=π/2 ⇒ 世界 −x 侧），
     即"人朝池面坐、琴在人与池之间"—— 临水抚琴。坐面高仍 0.452，落在水榭台基面 y 上。
     落位记进 QIN_SEAT 供 08 的坐姿人物精确落座（同 SEAT_SPOTS 的纪律：不在外面重算）。 */
  const qstool = mesh(new THREE.LatheGeometry(STOOL_PROF, 20), MAT.stone, { name:'propQinStool' });
  qstool.position.set(0, 0, 0.48);
  g.add(qstool);
  {
    const cy = Math.cos(yaw), sy = Math.sin(yaw);
    const fdx = -sy, fdz = -cy;                 // 局部"凳→桌心" = (0,−1) 旋转到世界
    QIN_SEAT.push({ x: +(x + 0.48 * sy).toFixed(4), z: +(z + 0.48 * cy).toFixed(4),
                    y: +y.toFixed(4), yaw: +Math.atan2(fdx, fdz).toFixed(4) });
  }
  return g;
}

/* ── 低案抚琴（跪坐）：一张 0.36 高的板足小案 + 同款古琴 + 一张草席 ───────────
   y 同样**显式给**（堂前月台面 1.30：台基是浮在地形上的独立网格，走 groundHeight
   会陷进去 1.5m —— 水缸与品茗桌都踩过这个坑）。
   案腿用**板足**（两端各一块竖板）而不是四条腿：低案的板足是最好认的特征，
   四条细腿在 0.3m 高度上会读成"小凳子"。草席铺在坐位下方，既压住袍摆与地面的
   接缝、也是"席地而坐"的道具；案面下的净空留给膝盖（案沿离坐位 0.62−0.22=0.40，
   跪坐时膝在 0.35~0.45 ⇒ 膝盖正好探到案沿之下，与真实跪坐弹琴一致）。 */
export function makeLowQinSet(x, z, y, yaw = 0){
  const g = new THREE.Group();
  g.position.set(x, y, z);
  g.rotation.y = yaw;
  const top = QIN_LOW.top;

  /* 案面 + 压边 + 一圈牙板 + 四条腿（马蹄足）。
     ⚠️ 腿不能做成"两端各一块竖板"（板足）：0.3m 高的板足在侧视里是一整块深色方块，
        读作"箱子/柜子"而不是案（2026-10-22 出图复核）。低案的识别特征恰恰是
        **面 + 窄牙板 + 细腿**，腿越细越读得出"这是张桌子"。 */
  const panel = mesh(box(1.30, 0.055, 0.44), MAT.wood, { name:'propLowQinTop' });
  panel.position.y = top - 0.0275; g.add(panel);
  const edge = mesh(box(1.34, 0.020, 0.48), MAT.woodDark, { name:'propLowQinEdge', cast:false });
  edge.position.y = top - 0.065; g.add(edge);
  const legH = top - 0.13;
  for (const sz of [-1, 1]){
    const ap = mesh(box(1.14, 0.072, 0.024), MAT.wood, { name:'propLowQinApron', cast:false });
    ap.position.set(0, top - 0.111, sz * 0.196); g.add(ap);
  }
  for (const sx of [-1, 1]){
    const ap = mesh(box(0.024, 0.072, 0.36), MAT.wood, { name:'propLowQinApron', cast:false });
    ap.position.set(sx * 0.565, top - 0.111, 0); g.add(ap);
  }
  for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]){
    const leg = mesh(box(0.046, legH, 0.046), MAT.woodDark, { name:'propLowQinLeg' });
    leg.position.set(sx * 0.548, legH / 2, sz * 0.168); g.add(leg);
    const hoof = mesh(box(0.058, 0.026, 0.058), MAT.woodDark, { name:'propLowQinHoof', cast:false });
    hoof.position.set(sx * 0.548, 0.013, sz * 0.168); g.add(hoof);
  }
  for (const sx of [-1, 1]){
    const rail = mesh(box(0.034, 0.032, 0.372), MAT.wood, { name:'propLowQinRail', cast:false });
    rail.position.set(sx * 0.548, 0.095, 0); g.add(rail);
  }

  addQinModel(g, top);

  /* 草席：只比袍摆宽一点（大了会读成"一块白板垫在地上"），向后多留 0.16 收脚跟 */
  const mat = mesh(box(0.80, 0.014, 0.72), MAT.straw, { name:'propQinMat', cast:false });
  mat.position.set(0, 0.007, -QIN_LOW.seatBack - 0.02);
  g.add(mat);

  return g;
}

/* ══════════════════════════════════════════════════════════════
   ③ 盆景 + 花几（游廊沿廊）
   ══════════════════════════════════════════════════════════════
   ⚠️ y 同样显式给（游廊廊道铺装是平的，实测该段 −0.08~+0.07，取 0 比跟地形准 ——
   与 08 里夜步人物的取舍同款理由）。 */
export function makeFlowerStand(x, z, y, yaw = 0, variant = 0){
  const g = new THREE.Group();
  g.position.set(x, y, z);
  g.rotation.y = yaw;

  /* 花几：独挺式（面板 + 束腰 + 一根腿nos + 三弯腿底座）
     真实花几是"高瘦"的：面板 0.42、通高 0.78 —— 高瘦才好衬盆景。 */
  const panel = mesh(box(0.42, 0.055, 0.42), MAT.woodDark, { name:'propStandPanel' });
  panel.position.y = 0.755; g.add(panel);
  const waist = mesh(box(0.34, 0.055, 0.34), MAT.wood, { name:'propStandWaist', cast:false });
  waist.position.y = 0.700; g.add(waist);
  const col = mesh(new THREE.CylinderGeometry(0.055, 0.070, 0.60, 10), MAT.woodDark, { name:'propStandColumn' });
  col.position.y = 0.375; g.add(col);
  for (let i = 0; i < 3; i++){                       // 三弯腿（三条外撇的小腿）
    const a = i * TAU3 + 0.4 + jr(0.06);
    const foot = mesh(box(0.055, 0.16, 0.055), MAT.woodDark, { name:'propStandFoot', cast:false });
    foot.position.set(Math.cos(a) * 0.15, 0.075, Math.sin(a) * 0.15);
    foot.rotation.set(Math.cos(a) * 0.22, 0, -Math.sin(a) * 0.22);
    g.add(foot);
  }
  const ring = mesh(new THREE.TorusGeometry(0.145, 0.016, 6, 16), MAT.wood, { name:'propStandRing', cast:false });
  ring.rotation.x = Math.PI / 2; ring.position.y = 0.135; g.add(ring);

  /* 盆景：浅盆 + 一株"缩地成寸"的小树（干 + 2~4 团枝叶）。
     variant 0 = 松（针叶团、深绿，三层错落）／1 = 花（一团浅色花冠，配叶）。 */
  const pot0 = mesh(new THREE.CylinderGeometry(0.145, 0.118, 0.105, 14), MAT.celadon, { name:'propBonsaiPot' });
  pot0.position.y = 0.835; g.add(pot0);
  const rim = mesh(new THREE.CylinderGeometry(0.152, 0.152, 0.018, 14), MAT.celadon, { name:'propBonsaiRim', cast:false });
  rim.position.y = 0.888; g.add(rim);
  const soil = mesh(new THREE.CylinderGeometry(0.135, 0.135, 0.012, 12), MAT.rockDark, { name:'propBonsaiSoil', cast:false });
  soil.position.y = 0.893; g.add(soil);

  const trunkH = variant === 0 ? 0.30 : 0.22;
  const trunk = mesh(new THREE.CylinderGeometry(0.014, 0.024, trunkH, 8), MAT.trunk, { name:'propBonsaiTrunk' });
  trunk.position.set(jr(0.02), 0.899 + trunkH / 2, jr(0.02));
  trunk.rotation.z = jr(0.16);
  g.add(trunk);
  const nBlob = variant === 0 ? 3 : 2;
  for (let i = 0; i < nBlob; i++){
    const s = 0.085 - i * 0.016;
    const blob = mesh(new THREE.SphereGeometry(s, 10, 8),
      variant === 0 ? MAT.leafDeep : MAT.leaf, { name:'propBonsaiLeaf', cast:false });
    blob.scale.set(1.25, 0.62, 1.15);                 // 压扁 ⇒ 读成"云片"而不是球
    blob.position.set(jr(0.055), 0.899 + trunkH + i * 0.055 + jr(0.02), jr(0.055));
    g.add(blob);
  }
  return g;
}

/* ══════════════════════════════════════════════════════════════
   ④ 缸（养莲 / 养鱼）
   ══════════════════════════════════════════════════════════════
   江南庭院必有：庙前、天井、堂前两侧。用 LatheGeometry 车一个"大肚收口"的缸 ——
   关键在**口沿外撇**（直筒会读成水桶），所以轮廓最后一段要向外翻。
   ⚠️ y 和 makeQinSet / makeFlowerStand 同构，**必须显式给**：堂前那两口缸站在月台面上
   （铺装顶面 1.30），不是地形面上（那里 groundHeight ≈ −0.23）。原先本函数自己调
   groundHeight ⇒ 缸被放到月台底下/台基外沿，画面里只剩"草坪边一块半埋的绿东西"
   （2026-10-04 复核）。登记表里写 1.30、几何却用 −0.23，这种"表和实物不一致"是
   最坏的一类 bug：门禁按表复核会全绿，眼睛看画面才发现。 */
export function makeWaterVat(x, z, y, yaw = 0, withLotus = true){
  const g = new THREE.Group();
  g.position.set(x, y, z);
  g.rotation.y = yaw;

  const H = 0.62;
  const vg = PROP_CRAFT_HI ? makeWaterVatGeos() : null;
  const prof = [
    [0.20, 0.00], [0.28, 0.03], [0.36, 0.11], [0.42, 0.26],
    [0.44, 0.42], [0.43, 0.52], [0.42, 0.58], [0.47, 0.62],   // 口沿外撇
  ].map(([r, h]) => new THREE.Vector2(r, h));
  const body = mesh(vg ? vg.body : new THREE.LatheGeometry(prof, 24), MAT.celadonVat, { name:'propVatBody' });
  g.add(body);
  /* 缸内水面 */
  const wsurf = mesh(new THREE.CircleGeometry(0.405, PROP_CRAFT_HI ? 32 : 20), MAT.vatWater, { name:'propVatWater', cast:false });
  wsurf.rotation.x = -Math.PI / 2;
  wsurf.position.y = H - 0.10;
  g.add(wsurf);
  /* 缸沿下一圈回纹饰块（批次七双层斜边浮雕牌） */
  const studGeo = vg ? vg.stud : box(0.05, 0.09, 0.016);
  for (let i = 0; i < 8; i++){
    const a = i * (Math.PI * 2 / 8) + 0.2;
    const t = mesh(studGeo, MAT.stoneDark, { name:'propVatBand', cast:false });
    const studR = PROP_CRAFT_HI ? 0.439 : 0.448;
    t.position.set(Math.cos(a) * studR, 0.50, Math.sin(a) * studR);
    t.rotation.y = -a + Math.PI / 2;
    g.add(t);
  }
  if (withLotus){
    /* 缸养睡莲：3~4 片小圆叶浮在水面（保持 jr() 调用次数/顺序不变） */
    for (let i = 0; i < 4; i++){
      const a = i * 1.9 + jr(0.5), r = 0.06 + i * 0.055 + jr(0.03);
      const pad = mesh(new THREE.CircleGeometry(0.085 - i * 0.008, PROP_CRAFT_HI ? 20 : 12), MAT.lily, { name:'propVatPad', cast:false });
      pad.rotation.x = -Math.PI / 2;
      pad.rotation.z = jr(1.0);
      pad.position.set(Math.cos(a) * r, H - 0.085 + jr(0.006), Math.sin(a) * r);
      g.add(pad);
    }
  }
  return g;
}

/* 硬化批十六：⑤ 香炉 ～ ⑩ 花街铺地（原 L582–1130，549 行原文）已整簇搬去 14a-props-craft.js；此处原位只留门面。
   门面约束：import 后 export 同一批绑定，不写 export … from。17 名照旧由本文件转出，调用方零改动。
   末尾双换行沿用搬家前原样（原 L1299/L1300 两个空行 = 文件以 "\n\n" 结尾；这里把多出的一行并进说明，保持结尾恰好是 "\n\n"）。 */
import { makeCenser, setBlindsRoll, toggleBlinds, blindsRolled, blindsRoll, updateBlinds, makeBambooBlind, makeStationery, makeHangingScroll, WELL_TOP_H, makeWell, BUCKET_R, BUCKET_H, BUCKET_HANDLE_H, makeWoodBucket, makeWellWindlass, makeFlowerLane } from './14a-props-craft.js';
export { makeCenser, setBlindsRoll, toggleBlinds, blindsRolled, blindsRoll, updateBlinds, makeBambooBlind, makeStationery, makeHangingScroll, WELL_TOP_H, makeWell, BUCKET_R, BUCKET_H, BUCKET_HANDLE_H, makeWoodBucket, makeWellWindlass, makeFlowerLane };

/* ══════════════════════════════════════════════════════════════
   落点表 + 组装
   ══════════════════════════════════════════════════════════════
   ⚠️ 所有落点都是**射线实测**定的（outputs/_diag/props-spot.mjs：从空中下打、
   看真实命中面而不是地形公式）—— 台基/铺地/廊道都是浮在地形上的独立网格，
   拿 groundHeight 当落点会陷进去或悬空。
   ⚠️ 本表同时是门禁的**唯一真值源**：probe/props-guard.mjs 直接 import 本模块读它，
   再去场景里射线复核"每件是不是真坐落在它该在的面上"。 */
export const PROP_SPOTS = {
  /* 石桌石凳原在东草坪 (7.0,−6.0)；2026-10-29 老黄："把下棋的两个人和石凳石桌
     全部移到右侧亭子里面去，放在抚琴的人旁边"。
     水榭台基面 0.62（不是地形）；中心 (15.4,7.0) 在抚琴低案 (13.4,8.2) 东南侧约 2.3m，
     桌凳外缘 1.3m ⇒ 离东墙 0.65m、离南北坐槛最小 1.75m、离两盆兰花最近 1.65m，
     不碰四角柱（最近 (17.35,10.05)，中心距 3.64m）。yaw 0.55 保持原来的错位摆法。 */
  stoneTable: { x: 15.4, z: 7.0, yaw: 0.55, y: 0.62 },
  /* 水榭台基顶面 (13.4,8.2) 那套**高琴案 + 鼓凳**已于 2026-10-25 撤掉：
     改成"低案 + 跪坐"（AI 人物），见下面的 qinLow。留档：原来那套的落点与朝向就是
     qinLow 现在用的这一对坐标（同一处台面，只是换了案型与人）。 */
  /* 堂前低案抚琴（P2 跪坐）：桌面中心 + 跪坐位，两个点由 QIN_LOW 一处推出。 */
  qinLow:     { x: QIN_LOW.x, z: QIN_LOW.z, y: QIN_LOW.y, yaw: QIN_LOW.yaw },
  qinLowSeat: QIN_LOW_SEAT,
  /* 游廊东腿（x=24 那条；实测 (24.6,z) 屋面之下首个实体命中就是地面 ⇒ 廊内净空无栏杆） */
  stands:     [{ x: 24.6, z: 2.0 }, { x: 24.6, z: 6.0 }, { x: 24.6, z: 10.0 }],
  /* 堂前台基（实测 (±3.7,−7.4) 命中 1.30@paving —— 堂前月台面，踏跺两侧）。
     ⚠️ y 必须跟着落点一起写进表里：缸站的是**月台铺装面 1.30**，不是地形面 −0.23；
     早先 makeWaterVat 自己调 groundHeight，导致"表里 1.30 / 实物 −0.23"的不一致。
     ⚠️ z 从 −6.95 收到 −7.4：细扫（x=3.7 一线）显示月台前缘/压顶在 z ≈ −6.52，
     缸半径 0.44 ⇒ 圆心 −6.95 时缸沿刚好压在台边（外挑 0.09m）。退到 −7.4 后
     缸前沿 −6.96，离台边 0.44m，稳在月台面上。 */
  /* 2026-11-03 老黄"景观水缸悬空"：y 1.30 是 10-05 的实测，但 10-29 复核椅心那块
     月台面时实测只有 **1.24**（SEAT.floor，旧 1.30 是把门槛/铺地砖层的高当成面了）
     —— 缸底 1.30 挂在台面 1.24 之上，悬空 6cm（老黄红框的缝）。两口一起压到 1.24。 */
  vats:       [{ x: 3.7, y: 1.24, z: -7.4 }, { x: -3.7, y: 1.24, z: -7.4 }],
  /* 堂前中轴草地（实测 (0,−4.7) 命中 ground −0.232，正对踏跺与匾额） */
  censer:     { x: 0, z: -4.7 },
  /* 竹帘：水榭西向敞开面（额枋世界 x=11.05、y=4.25）三幅；游廊 z=−3.14 檐下两幅 */
  blindsPav:  [{ x: 11.15, y: 4.20, z: 4.0 }, { x: 11.15, y: 4.20, z: 6.4 }, { x: 11.15, y: 4.20, z: 8.8 }],
  blindsCor:  [{ x: 17.0, y: 3.10, z: -3.14 }, { x: 21.0, y: 3.10, z: -3.14 }],
  /* 堂内条案（04-buildings 的 altarTable：世界 (0,−14.15)，顶面 y=2.24） */
  stationery: { x: 0, y: 2.24, z: -14.15, yaw: Math.PI },
  /* 堂内后檐墙内表面（z=−16.64）；屏风在 x∈[−1.45,1.45] ⇒ 四轴挂在 ±3.6 / ±5.8 */
  scrolls:    [{ x: -5.8, z: -16.60 }, { x: -3.6, z: -16.60 }, { x: 3.6, z: -16.60 }, { x: 5.8, z: -16.60 }],
  /* ── 2026-10-05 ·「③ 景」两件（详见 outputs/_diag/props-spot-well-path.mjs 的实测记录）── */
  /* 古井：西草坪、芭蕉丛西侧的静角。实测 (−20.4,−6.1) 从 y=30 下打**只命中 ground −0.131**
     （地形公式 −0.128，差 3mm）；4m 内无他物（最近的是芭蕉 (−18.6,−3.2)，距 3.4m）；
     局部坡度 Δx(±1m)=−0.099、Δz(±1m)=+0.042 ⇒ 近水平，井台底面再下沉 0.04 就完全埋实。 */
  well:       { x: -20.4, z: -6.1, y: -0.131, yaw: 0.22 },
  /* 花街铺地：从南侧草坪通到井台南缘的一小段，沿**世界 Z** 铺 3.9m × 1.15m
     （yaw=π/2 ⇒ 局部 +X 映射到世界 −Z）。实测九点（四角 + 两长边中点 + 心 + 两端中线）
     全部只命中 ground：z=−5.45 一线 地形 −0.087~−0.144、z=−1.55 一线 −0.042~−0.094、
     中心 (−20.4,−3.5) 命中 −0.085；铺装逐点采样地形（见 makeFlowerLane），
     北端 (−5.45) 正好压到井台外缘 (−5.32) 之外 0.13m ⇒ 两者咬合、不留缝。
     ⚠️ y 记的是**中心**那一点的实测地面高（registry 的判据拿它跟中心射线比）。 */
  lane:       { x: -20.4, z: -3.5, y: -0.085, len: 3.9, wid: 1.15, yaw: Math.PI / 2 },
  /* ── 2026-10-06 老黄反馈 A：井边的两件（辘轳架子 + 地上那只桶）──
     ⚠️ 架子**不另给 (x,z)**：它就架在井口上，落点必须是井心 —— 于是本表里
     `wellFrame` 只声明"挂在井上"，真正的坐标在 buildProps 里读 PROP_SPOTS.well。
     （写第二份坐标 = 表与实物两处真值，坏起来是"架子偏出井口 30cm"这种只有看图才发现的不一致。） */
  /* 地上那只空桶：井台南偏西的空草地（实测 (−19.3,−7.05) 只命中 ground −0.204，
     距井心 1.41m ⇒ 在井台外径 0.80 之外、又在花街铺地北端 (−5.45) 以南 1.6m ⇒ 三件互不碰）。 */
  wellBucket: { x: -19.3, z: -7.05 },
  /* 汲水仕女的站位（老黄："井边取水的仕女"）。⚠️ 这**不是陈设**，登记进本表只为一件事：
     08 的 D_SCHEDULES 直接读它 ⇒ 「仕女 / 井 / 架子」三者的相对关系只有**一处**真值，
     辘轳摇柄朝哪一端也由它算出来（见 buildProps），将来挪井或挪人不必到处找数字。 */
  ladyWell:   { x: -19.2, z: -5.2, y: -0.174 },
};
const SCROLL_Y = 3.30;          // 挂画中心高度（后墙 1.24~5.69，取中偏上）

/* 门禁读的登记表：每件的世界落位 + 占地半径 + 顶高。
   半径用于"两两不重叠"与"邻域支撑面"两条判据（取值按各自最大水平尺寸的一半）。 */
export const PROP_REGISTRY = [];
const reg = (name, x, y, z, r, top) =>
  PROP_REGISTRY.push({ name, x: +x.toFixed(3), y: +y.toFixed(3), z: +z.toFixed(3), r, top: +top.toFixed(3) });

export function buildProps(){
  const g = new THREE.Group();
  g.name = 'props';

  const st = PROP_SPOTS.stoneTable;
  g.add(makeStoneTableSet(st.x, st.z, st.yaw, st.y));
  reg('石桌石凳', st.x, st.y, st.z, 1.30, 0.78);

  /* 古琴琴桌（高案 + 鼓凳）已于 2026-10-25 撤下：水榭改用"低案 + 跪坐"，
     由下面的 qinLow 一处承担（老黄："抚琴人应该在右侧凉亭里面，替代原有的低模"）。 */

  /* 水榭低案（跪坐抚琴）：桌面 0.36、案长 1.30 ⇒ 占地半径取 0.72、顶高 0.36+琴 0.10。
     y 用表里的台基顶面 0.62（不是地形 —— 台基是浮在地形上的独立网格）。 */
  const ql = PROP_SPOTS.qinLow;
  g.add(makeLowQinSet(ql.x, ql.z, ql.y, ql.yaw));
  reg('低案古琴', ql.x, ql.y, ql.z, 0.72, 0.46);

  PROP_SPOTS.stands.forEach((s, i) => {
    g.add(makeFlowerStand(s.x, s.z, groundHeight(s.x, s.z), i % 2 ? 0.35 : -0.25, i % 2));
    reg('盆景花几' + (i + 1), s.x, groundHeight(s.x, s.z), s.z, 0.36, 0.90);
  });

  PROP_SPOTS.vats.forEach((v, i) => {
    g.add(makeWaterVat(v.x, v.z, v.y, i * 1.1, true));
    reg('水缸' + (i + 1), v.x, v.y, v.z, 0.48, 0.64);   // y 取表里的月台面 1.30
  });

  const ce = PROP_SPOTS.censer;
  g.add(makeCenser(ce.x, ce.z, 0));
  reg('香炉', ce.x, groundHeight(ce.x, ce.z), ce.z, 0.34, 0.92);

  /* 竹帘：挂点在额枋下沿，帘自身从挂点往下垂 ⇒ 组原点给"顶部"，几何用负 Y 往下长。 */
  for (const b of PROP_SPOTS.blindsPav){
    const bl = makeBambooBlind(2.35, 2.30, { yaw: Math.PI / 2 });
    bl.position.set(b.x, b.y, b.z);
    bl.name = 'propBlindPav';
    g.add(bl);
    reg('竹帘·水榭', b.x, b.y - 2.30, b.z, 1.25, 2.34);
  }
  for (const b of PROP_SPOTS.blindsCor){
    const bl = makeBambooBlind(2.35, 2.20, { yaw: 0 });
    bl.position.set(b.x, b.y, b.z);
    bl.name = 'propBlindCor';
    g.add(bl);
    reg('竹帘·游廊', b.x, b.y - 2.20, b.z, 1.25, 2.24);
  }

  const sa = PROP_SPOTS.stationery;
  g.add(makeStationery(sa.x, sa.y, sa.z, sa.yaw));
  reg('文房四宝', sa.x, sa.y, sa.z, 0.50, 0.42);   // r/top 按"笔筒 + 立笔"的新占地重算（原 0.42/0.16）

  for (const s of PROP_SPOTS.scrolls){
    g.add(makeHangingScroll(s.x, SCROLL_Y, s.z, 0));   // 法线 +Z ⇒ 朝堂内
    reg('卷轴挂画', s.x, SCROLL_Y - 1.10, s.z, 0.50, 2.34);
  }

  /* ──「③ 景」两件：井 + 通到井台的花街铺地（都落在西草坪，刻意低调）──
     组原点 y = 表里射线实测的地面高（两件都**不吃** groundHeight，见各自工厂的注释）。 */
  const wl = PROP_SPOTS.well;
  g.add(makeWell(wl.x, wl.z, wl.y, wl.yaw));
  reg('古井', wl.x, wl.y, wl.z, 0.80, WELL_TOP_H);    // r 按井台外径 1.52/2、top 按通高（= WELL_TOP_H）

  /* ── 井上辘轳架子（老黄 A3）──
     ① 落点 = 井心（读 PROP_SPOTS.well，不另写坐标）；
     ② 组原点 y 也 = 井的地面高（与 makeWell 同一个数）⇒ 立柱底埋进井台 0.15m；
     ③ 摇柄（局部 +X）**朝向汲水的人**：把井→仕女的方向作为局部 +X。
        rotation.y = θ 时局部 +X 映射到世界 (cosθ, 0, −sinθ)，要它 = (dx, dz)
        ⇒ θ = atan2(−dz, dx)。汲水人站在摇柄这端，伸手就够得着。 */
  const lw = PROP_SPOTS.ladyWell;
  const wdx = lw.x - wl.x, wdz = lw.z - wl.z;
  const wLen = Math.hypot(wdx, wdz) || 1;
  const frame = makeWellWindlass(Math.atan2(-wdz / wLen, wdx / wLen));
  frame.position.set(wl.x, wl.y, wl.z);
  g.add(frame);
  reg('井上辘轳', wl.x, wl.y, wl.z, 0.60, WELL_TOP_H + 1.20);   // top = 柱顶 + 横梁，见 makeWellWindlass

  /* ── 井边地上那只空桶（老黄 A4）：与仕女手上那只**同款同尺寸**，略歪着放 ── */
  const wb = PROP_SPOTS.wellBucket;
  const wbY = groundHeight(wb.x, wb.z);
  const wbucket = makeWoodBucket();
  wbucket.position.set(wb.x, wbY, wb.z);
  wbucket.rotation.set(0.10, 0.7, 0.13);              // 歪着靠地（"随手搁下"的读感）
  wbucket.name = 'propWellBucketGround';
  g.add(wbucket);
  /* ⚠️ 桶是**斜放的**：桶底不再水平 ⇒ 支撑判据量到的是桶壁/桶底的一个角，
     与 groundHeight 的差被倾角放大（0.095·sin0.13 ≈ 1.2cm），仍在 ±0.18 容差内。 */
  reg('井边水桶', wb.x, wbY, wb.z, 0.16, 0.30);

  const ln = PROP_SPOTS.lane;
  g.add(makeFlowerLane(ln.x, ln.z, ln.y, ln.len, ln.wid, ln.yaw));
  reg('花街铺地', ln.x, ln.y, ln.z, 2.05, 0.09);       // r 按 3.9×1.15 的半对角、top 按瓦片露头
  return g;
}

