// 12g-phenology: 苏州花历（按旬的物候曲线）+ 季节代表日 + 节令挂钩 —— 纯数据模块（2026-10-30）。
/* 为什么要有它（审查 B1 / S4）：旧的季节表每季只有一个数，显隐又一律按 `> 0.03` 判 ⇒
   春 lotusShow 0.05 就是"春天满池荷花莲蓬"，秋 plumBlossomShow 0.15 就是"秋天梅花满树"，
   夏秋 wisteriaShow 一个键同时管花和叶 ⇒ "夏秋紫藤挂满花串"，秋 peachFruitShow 0.7 ⇒ "秋天桃子还在树上"。
   现在改成：每个物候通道一条**按旬**的 0..1 曲线，四个季节按钮各对应一个**代表日**，
   参数合成时在曲线上取值（12a composeEnv）。曲线是连续的 ⇒ 切季节仍走 mixInto 平滑过渡。
   ⚠️ 本文件**零 import**，node 下直接单测（probe/env-phenology-unit.mjs 锁住"春无荷花 / 秋无梅花 /
      夏秋无紫藤花 / 秋无桃子"等常识）。日期工具复用 12h-solar（同样零依赖）。
   数据口径：苏州 / 拙政园的大致花期（写意为主，旬级精度足矣）——
     梅花 2 月上旬 ~ 3 月上旬；腊梅 12 月中旬 ~ 2 月上旬；桃花 3 月下旬 ~ 4 月上旬；
     紫藤 4 月中旬 ~ 5 月上旬；荷叶 4 月下旬出水、5 月下旬起铺满；荷花 6 月下旬 ~ 8 月下旬；
     莲蓬 7 月下旬 ~ 9 月（残荷留到 10 月中旬）；桃子 7 月；桂花 9 月下旬 ~ 10 月中旬；
     银杏 / 枫秋色 11 月中下旬。 */
import { doyOf, dateOfDoy, wrapDoy } from './12h-solar.js';

/* ── 旬坐标 ── x ∈ [0,36)：x = (月-1)*3 + 旬序(上0/中1/下2) + 旬内分数。
   例：2 月上旬 = [3,4)，4 月中旬 = [10,11)，12 月下旬 = [35,36)。下旬按当月实际天数（8~11 天）。 */
const MDAYS = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
export function xunOfDoy(doy){
  const { month, day } = dateOfDoy(doy);
  const k = Math.min(2, Math.floor((day - 1) / 10));
  const len = k < 2 ? 10 : MDAYS[month - 1] - 20;
  return (month - 1) * 3 + k + (day - 1 - 10 * k) / len;
}

/* ── 花历曲线 ── 每条是按 x 升序的关键点 [x, v]，**跨年循环**（最后一点与第一点之间绕过年底插值），
   点间用 smoothstep 过渡（花开花谢是慢起慢收，不是折线）。
   ⚠️ 只写"相对盛期"的 0..1；各消费端自己决定怎么用（显隐阈值 / 实例数比例 / GLB 缩放）。 */
export const PHENO = {
  plumRed:      [[2.5, 0], [3.0, 0.6], [3.6, 1], [6.4, 1], [7.0, 0.3], [7.4, 0]],           // 红梅 2上~3上
  plumYellow:   [[3.4, 1], [4.0, 0.4], [4.5, 0], [33.3, 0], [34.0, 0.7], [34.6, 1]],        // 腊梅 12中~2上（跨年）
  peachBlossom: [[7.4, 0], [8.0, 0.7], [8.5, 1], [9.8, 1], [10.5, 0.3], [11.0, 0]],         // 桃花 3下~4上
  peachPetal:   [[9.0, 0], [10.0, 0.4], [10.8, 1], [11.5, 0.5], [12.3, 0]],                 // 落花：花期尾声最多
  peachLeaf:    [[8.5, 0], [9.5, 0.15], [10.5, 0.6], [11.5, 1], [30.0, 1], [31.5, 0.4], [32.5, 0]],  // 先花后叶，11 月落尽
  /* 桃果全程（2026-12-13 polish21 · 老黄："桃树发芽 — 桃花 — 青桃 — 熟桃"）：旧曲线只有 7 月熟桃一段，
     5~6 月树上空着。现在花谢后（4 下）就坐果，青果一路长大、7 月转红 —— 大小 / 熟度另走两条标量曲线。
     ⚠️ 四季代表日的取值逐位不变：春 4/12（x≈10.1）= 0、夏 7/10（x≈18.9）= 1、秋冬 = 0（env-phenology-unit 锁着）。 */
  peachFruit:   [[11.4, 0], [12.0, 0.8], [12.6, 1], [20.6, 1], [21.2, 0.3], [21.6, 0]],     // 坐果 4下 → 采收 7 月底
  peachFruitSize:[[11.4, 0.22], [13.5, 0.42], [16.0, 0.78], [17.8, 1], [21.6, 1], [22.4, 0.22]],  // 标量：幼果 → 成果
  peachFruitRipe:[[15.8, 0], [17.2, 0.5], [18.0, 0.86], [18.6, 1], [21.6, 1], [22.4, 0]],         // 标量：青 → 红晕
  /* 桃花开放度（标量）：花期前段是"花苞"（小、色深），盛花 = 1，谢花时收小（花瓣在落）。春代表日 = 1。 */
  peachBloomOpen:[[7.0, 0.22], [8.0, 0.42], [8.6, 1], [10.4, 1], [11.0, 0.55], [12.0, 0.22]],
  /* 青梅（只红梅挂果；腊梅是蜡梅科，不结梅子）：4 中坐果，6 月入梅时转黄 —— "黄梅时节家家雨"。 */
  plumFruit:     [[10.8, 0], [11.6, 0.8], [12.3, 1], [16.4, 1], [17.0, 0.4], [17.6, 0]],
  plumFruitSize: [[10.8, 0.45], [12.6, 0.8], [14.0, 1], [17.6, 1], [18.0, 0.45]],
  plumFruitRipe: [[14.4, 0], [15.4, 0.6], [15.9, 1], [17.6, 1], [18.0, 0]],
  wisteriaBloom:[[9.5, 0], [10.0, 0.6], [10.5, 1], [12.6, 1], [13.2, 0.3], [13.6, 0]],      // 紫藤花 4中~5上
  wisteriaLeaf: [[10.0, 0], [10.8, 0.5], [11.8, 1], [30.5, 1], [31.5, 0.4], [32.3, 0]],     // 紫藤叶 4~11 月（落叶藤本）
  lotusLeaf:    [[8.2, 0], [9.0, 0.25], [10.0, 0.55], [11.0, 0.85], [11.6, 1], [28.5, 1], [30.0, 0.5], [31.5, 0.1], [32.0, 0]],  // 荷叶 3 月中出水、4 月中铺满
  lotusBud:     [[15.0, 0], [15.6, 0.5], [16.2, 1], [17.2, 1], [17.8, 0.3], [18.3, 0]],     // 荷苞 6 月（"小荷才露尖尖角"后的花苞）
  lotusFlower:  [[16.4, 0], [17.0, 0.5], [17.6, 1], [23.2, 1], [23.9, 0.4], [24.4, 0]],     // 荷花 6下~8下
  lotusPod:     [[19.4, 0], [20.0, 0.5], [20.6, 1], [26.4, 1], [27.6, 0.7], [28.8, 0.2], [29.4, 0]],  // 莲蓬 7下~9 月，残荷到 10中
  osmanthus:    [[25.5, 0], [26.0, 0.6], [26.5, 1], [28.4, 1], [29.0, 0.2], [29.4, 0]],     // 桂花 9下~10中（园中暂无桂树：数据先行）
  autumnFoliage:[[29.5, 0], [30.4, 0.5], [31.0, 1], [32.6, 1], [33.4, 0.3], [34.0, 0]],     // 银杏 / 枫秋色 11中下（同上，暂无消费端）
  /* ── 马厩后花圃（2026-12-02）：一畦一季一种的"换季摆花"，曲线即"摆上 → 盛花 → 撤换"。 ── */
  gardenOrycho:   [[5.5, 0], [6.5, 0.6], [7.3, 1], [10.8, 1], [11.6, 0.3], [12.2, 0]],      // 二月兰 3上~4中（4/12 仍盛）
  /* 牡丹（2026-12-07 · 节令接入微调）：起点 9.0 → 9.4（= 4/5 清明）⇒ 清明交节日仍是花苞、谷雨（4/20）盛开，
     合"谷雨三朝看牡丹"。⚠️ 只动了 x < 9.95 这一段：春季代表日 4/12（x≈10.1）仍取 1，默认四季画面不变。 */
  gardenPeony:    [[9.4, 0], [9.75, 0.6], [9.95, 1], [12.4, 1], [13.0, 0.3], [13.4, 0]],     // 牡丹 4上~5上（苏州清明后至谷雨）
  gardenPeonyLeaf:[[6.5, 0], [8.0, 0.6], [9.0, 1], [30.0, 1], [31.5, 0.3], [32.2, 0]],       // 牡丹叶：3 月萌、11 月落
  gardenDaylily:  [[15.0, 0], [15.8, 0.6], [16.4, 1], [20.4, 1], [21.0, 0.3], [21.4, 0]],     // 萱草 6~7 月
  gardenHollyhock:[[13.8, 0], [14.6, 0.6], [15.2, 1], [20.0, 1], [20.8, 0.3], [21.2, 0]],     // 蜀葵 5下~7 月
  gardenHydrangea:[[14.0, 0], [14.8, 0.6], [15.4, 1], [20.4, 1], [21.4, 0.3], [22.0, 0]],     // 绣球 5中~7 月
  gardenHydrangeaLeaf:[[9.0, 0], [10.2, 0.6], [11.0, 1], [31.0, 1], [32.2, 0.3], [32.8, 0]],  // 绣球叶 4~11 月
  gardenMum:      [[26.8, 0], [27.4, 0.6], [27.9, 1], [32.4, 1], [33.0, 0.3], [33.4, 0]],     // 菊 10上~11下（苏州菊展）
  gardenCamellia: [[0.0, 1], [7.6, 1], [8.6, 0.3], [9.2, 0], [33.0, 0], [34.0, 0.6], [34.8, 1]],  // 山茶 12中~3中（跨年）
  gardenNarcissus:[[0.0, 1], [4.8, 1], [5.6, 0.3], [6.2, 0], [33.4, 0], [34.2, 0.6], [35.0, 1]],  // 水仙 12中~2中（跨年）
  gardenWintersweet:[[3.4, 1], [4.0, 0.4], [4.5, 0], [33.3, 0], [34.0, 0.7], [34.6, 1]],       // 蜡梅 12中~2上（同园中腊梅曲线）
  gardenWintersweetLeaf:[[9.0, 0], [10.5, 0.7], [11.5, 1], [30.5, 1], [32.0, 0.2], [33.0, 0]], // 蜡梅叶：4 月展叶、11 月落尽（冬天只剩枝与花）
  gardenNandinaBerry:[[0.0, 1], [6.0, 1], [7.5, 0.3], [8.5, 0], [29.5, 0], [31.0, 0.6], [32.0, 1]], // 南天竹红果 11~3 月
  /* ── 花圃补档（2026-12-13 polish21 · 老黄："花圃四季更迭，常绿常彩"）：旧花历 8 月下 ~ 9 月、2 月中 ~ 3 月上
     两段没有当季的花。补四种苏州宅园常见花：迎春（早春）、芍药（牡丹之后）、玉簪（盛夏墙阴）、秋海棠（夏末秋初）。
     ⚠️ ?garden2=0 时这四种不建（逃生口，见 15f）。 */
  gardenJasmine:    [[3.6, 0], [4.3, 0.6], [4.8, 1], [7.2, 1], [7.9, 0.3], [8.4, 0]],          // 迎春 2中~3中
  gardenJasmineLeaf:[[7.4, 0], [8.6, 0.6], [9.6, 1], [30.5, 1], [32.0, 0.3], [33.0, 0]],       // 迎春叶：花后展叶
  gardenPaeonia:    [[11.9, 0], [12.3, 0.6], [12.7, 1], [14.0, 1], [14.6, 0.3], [15.0, 0]],    // 芍药 5上~5中（"立夏三朝看芍药"）
  gardenPaeoniaLeaf:[[8.2, 0], [9.5, 0.5], [10.8, 1], [28.5, 1], [30.0, 0.3], [31.0, 0]],      // 芍药叶 3下~10 月
  gardenHosta:      [[19.2, 0], [19.8, 0.6], [20.3, 1], [24.6, 1], [25.3, 0.3], [25.8, 0]],    // 玉簪 7中~8下
  gardenHostaLeaf:  [[9.5, 0], [10.6, 0.5], [11.6, 1], [29.5, 1], [30.8, 0.3], [31.5, 0]],     // 玉簪叶 4~10 月
  gardenBegonia:    [[22.3, 0], [23.0, 0.6], [23.5, 1], [27.8, 1], [28.6, 0.3], [29.0, 0]],    // 秋海棠 8中~10上
  gardenBegoniaLeaf:[[15.5, 0], [16.8, 0.6], [17.8, 1], [29.5, 1], [30.6, 0.3], [31.2, 0]],    // 秋海棠叶 6~10 月
};

const ss = (t) => t * t * (3 - 2 * t);
export function phenoAt(curve, x){
  const k = PHENO[curve] || curve, n = k.length;
  let q = ((x % 36) + 36) % 36, a = null, b = null, x0 = 0, x1 = 0;
  for (let j = 0; j < n - 1; j++){
    if (q >= k[j][0] && q < k[j + 1][0]){ a = k[j]; b = k[j + 1]; x0 = a[0]; x1 = b[0]; break; }
  }
  if (!a){                                         // 末点 → 首点：绕过年底
    a = k[n - 1]; b = k[0]; x0 = a[0]; x1 = b[0] + 36;
    if (q < x0) q += 36;
  }
  const t = (x1 - x0) > 1e-9 ? (q - x0) / (x1 - x0) : 0;
  return a[1] + (b[1] - a[1]) * ss(Math.max(0, Math.min(1, t)));
}

/* ── 季节按钮 → 代表日 ──（季节仍是面板上的 4 档离散值；年内日序 doy 是它背后的内部量）
   选日的理由（同时兼顾花历与月相——月相按日期算，见 12h-solar）：
     春 4/12：桃花未谢、紫藤初放（两者唯一重叠的几天），荷叶尚未出水 ⇒ 春天没有荷花；
     夏 7/10：荷花盛期、桃子成熟、仍在梅雨（6中~7上）里 ⇒ 夏 + 细雨 = 梅雨；
     秋 10/12：桂花盛期、残荷莲蓬犹在，近望月（中秋前后的秋夜月色）；
     冬 1/22：腊梅盛开、红梅未开（红梅看梅机位另给 2/25），望月。 */
export const SEASON_DOY = {
  spring: doyOf(4, 12), summer: doyOf(7, 10), autumn: doyOf(10, 12), winter: doyOf(1, 22),
};
/* 两个看梅机位各自的日子（季节按钮仍落在"冬"，只是 doy 不同）：红梅 2/25 盛开、腊梅 1/22 盛开。 */
export const PLUM_VIEW_DOY = { plumRed: doyOf(2, 25), plumYellow: doyOf(1, 22) };

/* doy → 面板季节（按气象季：3~5 春 / 6~8 夏 / 9~11 秋 / 12~2 冬）。 */
export function seasonOfDoy(doy){
  const m = dateOfDoy(doy).month;
  return m >= 3 && m <= 5 ? 'spring' : m >= 6 && m <= 8 ? 'summer' : m >= 9 && m <= 11 ? 'autumn' : 'winter';
}

/* ── 合成用：doy → 参数集里的物候通道 ──
   键名沿用 12f-season 存在性表的老名字（lotusShow / lilyShow / wisteriaShow / peach*Show /
   plumBlossomShow / lotusBud / lotusBloom / lotusPod），新拆出来的花 / 叶 / 果各自一个键：
     · wisteriaBloom（花串）与 wisteriaShow（叶）分开 —— 夏秋只剩叶；
     · plumRedShow / plumYellowShow 分开 —— 腊梅深冬、红梅早春；plumBlossomShow = 两者取大，
       仍管两树共用的花苞 / 凋花材质；
     · lotusPodShow 管程序化莲蓬（含花心托，所以取 max(荷花, 莲蓬)）；lotusShow 只管荷花瓣。
   GLB 池边荷花三态（lotusBud / lotusBloom / lotusPod）**一次只亮一态**：同一株的三个子节点叠在
   同一处，同时显示会穿插。取当前最强的那一态、保留它的强度（作缩放），其余归零；
   切季节时两端各是一态，中间靠 mixInto 的插值完成"苞 → 花 → 蓬"的交接（与旧做法同）。 */
export function phenoChannels(doy){
  const x = xunOfDoy(wrapDoy(doy));
  const v = (c) => phenoAt(c, x);
  const red = v('plumRed'), yellow = v('plumYellow');
  const flower = v('lotusFlower'), pod = v('lotusPod'), bud = v('lotusBud');
  const stage = [['lotusBud', bud], ['lotusBloom', flower], ['lotusPod', pod]]
    .reduce((best, s) => (s[1] > best[1] ? s : best), ['', 0.02]);
  return {
    plumRedShow: red, plumYellowShow: yellow, plumBlossomShow: Math.max(red, yellow),
    peachBlossomShow: v('peachBlossom'), peachPetalShow: v('peachPetal'),
    peachShow: v('peachLeaf'), peachFruitShow: v('peachFruit'),
    peachFruitSize: v('peachFruitSize'), peachFruitRipe: v('peachFruitRipe'), peachBloomOpen: v('peachBloomOpen'),
    plumFruitShow: v('plumFruit'), plumFruitSize: v('plumFruitSize'), plumFruitRipe: v('plumFruitRipe'),
    wisteriaBloom: v('wisteriaBloom'), wisteriaShow: v('wisteriaLeaf'),
    lilyShow: v('lotusLeaf'), lotusShow: flower, lotusPodShow: Math.max(flower, pod),
    lotusBud: stage[0] === 'lotusBud' ? stage[1] : 0,
    lotusBloom: stage[0] === 'lotusBloom' ? stage[1] : 0,
    lotusPod: stage[0] === 'lotusPod' ? stage[1] : 0,
    osmanthusShow: v('osmanthus'), autumnFoliage: v('autumnFoliage'),
    gardenOrycho: v('gardenOrycho'), gardenPeony: v('gardenPeony'), gardenPeonyLeaf: v('gardenPeonyLeaf'),
    gardenDaylily: v('gardenDaylily'), gardenHollyhock: v('gardenHollyhock'), gardenHydrangea: v('gardenHydrangea'),
    gardenHydrangeaLeaf: v('gardenHydrangeaLeaf'), gardenMum: v('gardenMum'), gardenCamellia: v('gardenCamellia'),
    gardenNarcissus: v('gardenNarcissus'), gardenWintersweet: v('gardenWintersweet'),
    gardenWintersweetLeaf: v('gardenWintersweetLeaf'), gardenNandinaBerry: v('gardenNandinaBerry'),
    gardenJasmine: v('gardenJasmine'), gardenJasmineLeaf: v('gardenJasmineLeaf'), gardenPaeonia: v('gardenPaeonia'),
    gardenPaeoniaLeaf: v('gardenPaeoniaLeaf'), gardenHosta: v('gardenHosta'), gardenHostaLeaf: v('gardenHostaLeaf'),
    gardenBegonia: v('gardenBegonia'), gardenBegoniaLeaf: v('gardenBegoniaLeaf'),
  };
}

/* ── 梅雨 / 春雨 / 冷雨：同一个"细雨"天气按日期换名（审查 B3 / S2）── */
export const MEIYU = { from: doyOf(6, 11), to: doyOf(7, 10) };   // 6 月中旬 ~ 7 月上旬
export function drizzleKind(doy){
  const d = wrapDoy(doy), m = dateOfDoy(d).month;
  if (d >= MEIYU.from && d <= MEIYU.to) return 'meiyu';
  if (m >= 3 && m <= 5) return 'spring';
  if (m === 12 || m <= 2) return 'winter';
  return m >= 9 ? 'autumn' : 'summer';
}
const DRIZZLE_LABEL = { meiyu: '梅雨绵绵', spring: '春雨如酥', winter: '冬雨清寒', autumn: '秋雨潇潇', summer: '细雨霏霏' };
export const drizzleLabel = (doy) => DRIZZLE_LABEL[drizzleKind(doy)];

/* ── 节令挂钩（审查 B4 / B5）：灯会、烟花仍可手动随时开，但在"对的季节"开时把日子拨到节日当天 ——
   于是月相自动对上（上元 / 中秋是望月，除夕是朔月无月），花历也对上（上元红梅正开）。
   2027 年：春节 2/6 ⇒ 除夕 2/5、上元 2/20；中秋 9/15（与 12h-solar 的月相公式互验：望 0.47~0.48、朔 ≈1.0）。 */
export const FESTIVAL_DAYS = {
  shangyuan: { label: '上元灯会·正月十五', doy: doyOf(2, 20), season: 'winter', kind: 'lantern' },
  zhongqiu:  { label: '中秋赏月·八月十五', doy: doyOf(9, 15), season: 'autumn', kind: 'lantern' },
  chuxi:     { label: '除夕烟花·辞旧迎新', doy: doyOf(2, 5),  season: 'winter', kind: 'fireworks' },
};
/* 当前季节下某类节庆对应哪个节日（没有就 null ⇒ 只开景、不拨日子）。 */
export function festivalFor(kind, season){
  for (const k in FESTIVAL_DAYS){
    const f = FESTIVAL_DAYS[k];
    if (f.kind === kind && f.season === season) return { id: k, ...f };
  }
  return null;
}

/* ── season/doy 归一化（P3 审计：season 与 day-of-year 同传时不能各说各话）──────
   规则（被 env-state-unit.mjs 锁定）：
     · 显式 doy 优先：只要给了合法 doy，就用它反推季节（season 参数只作无 doy 时的回退）；
     · 只给 season：落到该季代表日（SEASON_DOY）；
     · 都不给 / 非法：保守回 spring 代表日。
   这样"冬 + 7/10"会被归一成 summer/SEASON_DOY.summer，而不是留下互相矛盾的状态。 */
/* seasonOf（2026-12-07 · 节令）：doy → 季节的规则，默认气象季；「跟随真实节令」时 12-env 传入
   12j 的 termSeasonOfDoy（四立为界），于是 5/20 = 夏、11/20 = 冬，不与 HUD 上的节气打架。 */
export function resolveSeasonDoy(season, doy, seasonOf = seasonOfDoy){
  const hasDoy = Number.isFinite(doy);
  if (hasDoy){
    const d = wrapDoy(doy);
    return { season: seasonOf(d), doy: d };
  }
  const s = (season && SEASON_DOY[season] != null) ? season : 'spring';
  return { season: s, doy: SEASON_DOY[s] };
}

/* ── 季节材质目标通道（P3 审计：春↔夏叶色/冬季香蕉材质不能在季节赋值瞬间跳变）────
   这些值是"预设端点"，由 12a-presets 的 env mixer（mixInto）在过渡时连续插值。
   只列审计点名的通道；未列通道保持既有行为。 */
const SEASON_MATERIAL_TARGETS = {
  spring: { willowLeafBrightness: 1.30, bambooLeafBrightness: 1.35, bambooDeepLeafBrightness: 1.25, bananaEnvMapIntensity: 0.5, bananaRoughness: 0.7, bananaDry: 0 },
  summer: { willowLeafBrightness: 1.0,  bambooLeafBrightness: 1.0,  bambooDeepLeafBrightness: 1.0,  bananaEnvMapIntensity: 0.5, bananaRoughness: 0.7, bananaDry: 0 },
  autumn: { willowLeafBrightness: 1.0,  bambooLeafBrightness: 1.0,  bambooDeepLeafBrightness: 1.0,  bananaEnvMapIntensity: 0.5, bananaRoughness: 0.7, bananaDry: 0.35 },
  winter: { willowLeafBrightness: 1.0,  bambooLeafBrightness: 1.0,  bambooDeepLeafBrightness: 1.0,  bananaEnvMapIntensity: 0.05, bananaRoughness: 0.96, bananaDry: 1 },
};
export function seasonMaterialTargets(season){
  const src = SEASON_MATERIAL_TARGETS[season] || SEASON_MATERIAL_TARGETS.spring;
  return { ...src };
}

/* ── 气温与呵气可见度（2026-12-04 polish7）─────────────────────────────────────
   冬天人/马口鼻冒白气，原来只看"面板季节 == winter"：腊月清晨与冬日正午一样浓，
   深秋清晨（实际已到 5℃ 上下）却一口气都没有。改成按**苏州气候**算一个气温，再换成可见度：
     · 月均温（苏州 1991-2020 气候平均，取整到 0.1℃）按 doy 在月中点之间线性插值（年环）；
     · 日较差：cos 型，峰在 14:30、谷在 02:30；晴夜辐射降温大、阴雨日较差小；
     · 天气偏置：雪 −3、雪霁 −2、暴雨 −2、细雨 −1；
     · 可见度 = clamp((10 − T)/9)：10℃ 以上看不见，1℃ 以下最浓；湿天（雾、细雨、雨后、雪）
       水汽近饱和，同温更显 ×1.2。
   纯函数，无 THREE / 无 DOM；06n-breath 每帧读一次（只是十几次算术）。 */
export const SUZHOU_TMEAN = Object.freeze([3.9, 5.9, 9.8, 15.6, 20.9, 24.6, 28.6, 28.2, 24.3, 18.9, 12.9, 6.5]);
const TEMP_WX = Object.freeze({
  clear:     { off:  0,   amp: 4.5, hum: 1.0 },
  snowclear: { off: -2,   amp: 5.0, hum: 1.0 },
  overcast:  { off:  0,   amp: 2.5, hum: 1.0 },
  mist:      { off:  0,   amp: 2.5, hum: 1.2 },
  afterrain: { off: -0.5, amp: 3.0, hum: 1.2 },
  drizzle:   { off: -1,   amp: 2.0, hum: 1.2 },
  storm:     { off: -2,   amp: 2.0, hum: 1.0 },
  thunder:   { off: -1,   amp: 2.5, hum: 1.0 },
  snow:      { off: -3,   amp: 1.5, hum: 1.2 },
});
export function airTempC(doy, hour, weather){
  const W = TEMP_WX[weather] || TEMP_WX.clear;
  /* 月中点：第 m 月（0 起）约在 doy = 15.2 + 30.44·m */
  let x = ((doy - 15.2) / 30.44) % 12; if (x < 0) x += 12;
  const i = Math.floor(x), f = x - i;
  const mean = SUZHOU_TMEAN[i] + (SUZHOU_TMEAN[(i + 1) % 12] - SUZHOU_TMEAN[i]) * f;
  return mean + W.off + W.amp * Math.cos(2 * Math.PI * (hour - 14.5) / 24);
}
export function breathVisibility(doy, hour, weather){
  const W = TEMP_WX[weather] || TEMP_WX.clear;
  const v = Math.max(0, Math.min(1, (10 - airTempC(doy, hour, weather)) / 9));
  return Math.min(1, v * W.hum);
}
