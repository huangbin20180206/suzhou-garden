// 08d-tour: 巡游与机位（2026-10-15 W1 从 08-assemble.js 纯搬家：257-419 步行路径＋3455-3824 机位/巡游）。
// 逻辑一字不动；两处顶层 IIFE（WALK_PATH / VIEWPOINTS）因依赖求值时序，转成 build 函数，
// 由 08-assemble 在原行号位置调用 —— 搬家前后求值顺序逐字一致。
//   2026-12-18 硬化批十三：上列「步行环线 / 机位飞行 / 开场运镜 / 机位表」（原 L19–573）已整簇搬去 08g-walk-cam.js；留在本文件的只有「带字幕巡游 + 演示动线」。
import { THREE } from '../vendor.js';
import { HOOKS } from './00-config.js';
import { camera, controls, CAM_MIN_DIST, PROBE_DRIVEN } from './02-scene.js';
import { envEl } from './12-env.js';
import { artisticNoteFor } from './16b-artistic-note.js';
/* polish21 光阴流转：日子 → 节气 / 候 / 花事。三个都是零依赖纯函数模块（只 import 12h），不成环。 */
import { doyOf, dateOfDoy, SITE } from './12h-solar.js';
import { solarTermOf, bjMidnightMs } from './12j-solarterm.js';
import { phenoChannels } from './12g-phenology.js';
/* 第 4 批：减弱动效单例 + 自动运镜时长（零依赖模块，不新增环） */
import { MOTION, demoSealChars, sealOrder, demoStatsLine, demoStepFilter, demoDriftOn } from './00c-ux.js';
/* 景点显示名（机位按钮/字幕）集中在 03a-names，主堂/凉亭改名只改那一处 */
import { SITE_NAMES as SN, HALL_COUPLET } from './03a-names.js';
/* 硬化批十三门面：步行环线 / 机位飞行 / 开场运镜 / 机位表已搬去 08g-walk-cam.js。门面约束：import 后 export 同一批绑定，不写 export … from；
   这一条 import 排在最后：ESM 按 import 声明顺序深度优先求值 ⇒ 08g 的模块体仍在上面这些依赖求值之后、本模块体之前执行，与搬家前同一时点。 */
import { WALK_ROUTE, WALK_PATH, buildWalkPath, walkPointAt, WALKERS, WALK_SPEED, WALK_TURN, WALK_STRIDE, WALK_BOB, WALK_SWAY, CAM_FLY, flyTo, cancelCamFly, updateCamFly, INTRO, introActive, introStart, introCancel, updateIntro, introMaybeAuto, VIEWPOINTS, buildViewpoints, gotoViewpoint } from './08g-walk-cam.js';
export { WALK_ROUTE, WALK_PATH, buildWalkPath, walkPointAt, WALKERS, WALK_SPEED, WALK_TURN, WALK_STRIDE, WALK_BOB, WALK_SWAY, CAM_FLY, flyTo, cancelCamFly, updateCamFly, INTRO, introActive, introStart, introCancel, updateIntro, introMaybeAuto, VIEWPOINTS, buildViewpoints, gotoViewpoint };

/* ── P2-2 带字幕巡游 ──
   在既有 gotoViewpoint/flyTo 之上加一层"按序自动走 + 每站出字幕"：
   · 顺序见下方 TOUR_ORDER（2026-10-17 起 10 站），首站从当前画面飞过去（flyTo 语义不变）；
   · 每站停留 dwell（默认 6s，含 1.4s 飞行），字幕在飞行开始即出（边飞边读）；
   · 用户一接管（pointerdown/wheel/任意导览键/时辰滑杆）即停巡游并收字幕 —
     巡游是"带看"，不是"锁死"，接管权永远在用户手里；
   · __garden 暴露 tourStart/tourStop/tourState 供探针驱动与断言。 */
/* ── 演示动线（2026-12-10 · 为 12-24 分享做的 `?demo=1`）───────────────────────────
   为什么不是"再写一个巡游"：巡游（TOUR）的定位是"带看"，用户一碰就停（tourUserTakeover）。
   演示要的恰恰相反 —— **给讲的人一条不用动脑子的线**，所以它是独立的一套状态机，
   不碰 TOUR.on，也不会被 pointerdown 打断（讲的人可能要指着屏幕讲）。
   为什么不新建场景：项目已有 12 个机位 / 4 季 × 4 时 / 灯会 / 烟花 / 明信片。
   缺的从来不是素材，是**顺序**和**说什么**。所以这里只做一件事：
   把"哪一站、什么季节、什么时辰、什么天气、字幕写什么"排成表，然后照着走。

   ⚠️ 与巡游的两处刻意差异：
     ① **允许改环境**：每一站带 season/time/weather（巡游全部锁在同一个时刻里，因为它是"看景"）；
     ② **不会被用户操作打断**：讲的人随时可能腾出手点屏幕。要停只有两个办法 ——
        再按一次按钮 / 按 Esc（`?demo=1` 页面上给了提示）。
   ⚠️ 每站的 dwell 是"停稳之后停多久"，飞行时间另计（不占 dwell）—— 低帧机器上不会"还没飞到就切"。

   ⚠️ 为什么这些站这么排：开场先给"这是个完整的园子"的全景（第一印象），
     然后从池南的立峰起手（最出片的一件），一路顺水不跳池，
     中段进堂看人（主客喝茶是"活的"证据），然后**用四季/昼夜把它变成一个会变的园子**，
     最后落在"可以带走"的明信片上（给听众一个能动手的落点）。 */
export const DEMO = { on: false, idx: 0, wait: 0, pending: null };
const DEMO_RAIN_CHAIN = (() => { try { return !/[?&]demorain=0(?:&|#|$)/.test(location.search); } catch { return true; } })();
/* polish22 · WOW①「今日」：开场字幕前缀按**观看当天**（北京日期）的节气与候 —— 分享那天打开，就说那天。
   只改字幕，不改场景日子（开场仍是夏日正午的全园）。?demotoday=0 关。 */
const DEMO_TODAY = (() => { try { return !/[?&]demotoday=0(?:&|#|$)/.test(location.search); } catch { return true; } })();
export function demoTodayLine(now = Date.now()){
  try {
    const st = solarTermOf(now);
    return `今天 ${st.today.month}月${st.today.day}日，${st.name} · ${st.houLabel} ${st.houText}。`;
  } catch { return ''; }
}
const _CN_NUM = ['', '一', '二', '三', '四', '五', '六', '七', '八', '九', '十',
  '十一', '十二', '十三', '十四', '十五', '十六', '十七', '十八', '十九', '二十'];
function _cnIdx(n){ return _CN_NUM[n] || String(n); }
const REVEAL_CAPTIONS = [
  ['一 · 几何骨架', '无现成场景贴图，建筑屋脊、斗拱、曲桥与太湖石全由代码算出的三维网格构成。'],
  ['二 · 素模白坯', '注入空间体块、日光阴影与环境光遮蔽，呈现建筑沙盘级比例与层次。'],
  ['三 · 赋彩生植', '粉墙黛瓦、书法匾联与竹柳荷花按程序化材质逐层着色铺开。'],
  ['四 · 活水生风', '实时池水倒影、顶点风场与游鱼飞鸟同时苏醒，静画化作活园。'],
];
const _SHICHEN = [
  [23, '子时', '星河入夜'], [1, '丑时', '夜阑人静'], [3, '寅时', '晓色熹微'],
  [5, '卯时', '晨光初照'], [7, '辰时', '晓雾渐散'], [9, '巳时', '日影斜映粉墙'],
  [11, '午时', '日中影正'], [13, '未时', '树影移砖'], [15, '申时', '斜阳映水'],
  [17, '酉时', '夕照满池'], [19, '戌时', '满园初灯'], [21, '亥时', '灯火映波'],
];
export function dayLapseLabel(hour){
  const h = ((hour % 24) + 24) % 24;
  const hh = Math.floor(h), mm = Math.floor((h - hh) * 60);
  const clock = `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
  let branch = '子时', mood = '星河入夜';
  for (const [start, b, m] of _SHICHEN){
    if (start === 23 ? (h >= 23 || h < 1) : (h >= start && h < start + 2)){ branch = b; mood = m; break; }
  }
  return `${clock} · ${branch} · ${mood}`;
}
const _DEMO_RAW_STEPS = [
  { view: 'overview', season: 'summer', time: 'noon', weather: 'clear', dwell: 7.0, today: true,
    drift: { yaw: 0.018 },
    title: '开场 · 一池水院',
    text: '这是一座取意于拙政园的小园：一池水、一圈廊、堂在水北、峰在池南。' },
  { cam: { pos: [17, 11.5, 21], target: [0, 3.2, -3], minDist: 2.0 },
    season: 'summer', time: 'morning', weather: 'clear', reveal: { secs: 12 }, dwell: 2.5,
    drift: { yaw: 0.022 },
    title: '造园推演 · 从代码到人间',
    text: '从纯几何线框、宣纸素模到赋彩生植与活水生风 —— 整座园子皆由代码即时演算。' },
  { view: 'hero', season: 'summer', time: 'morning', weather: 'clear', dwell: 6.0,
    drift: { yaw: -0.016 },
    title: '立峰 · 云根',
    text: '古人不叠石，是"置"石 —— 一峰特立，配石矶底座，岸上题名"云根"。' },
  { view: 'koi', season: 'summer', time: 'noon', weather: 'clear', autoBait: true, dwell: 7.0,
    drift: { yaw: 0.012 },
    title: '观鱼 · 活水有灵',
    text: '自动撒下一捧鱼食 —— 锦鲤与泳龟并非循环动画，它们会立刻放弃原轨聚拢抢食。' },
  { view: 'hall', season: 'summer', time: 'noon', weather: 'clear', dwell: 9.0,
    drift: { yaw: 0.008 },
    title: '远香堂 · 主客奉茶',
    text: '主人在堂上待客：举盏、叙话、起身、同游。这一整段是自动演出的。',
    awaitVisit: ['tea', 'sit'] },
  { cam: { pos: [8, 13.5, 6], target: [24, 8.8, -28], minDist: 3.0 },
    season: 'summer', hour: 15.8, weather: 'clear', dwell: 7.5, vista: true,
    drift: { yaw: 0.010 },
    title: '远山飞瀑 · 扁舟烟波',
    text: '越过粉墙望去，双峰飞瀑汇入大河；福船鼓帆顺流，扁舟艄公随波撑篙。' },
  { view: 'overview', season: 'autumn', hour: 5.6, weather: 'clear',
    day: { from: 5.6, to: 22.8, secs: 12 }, dwell: 2.5,
    drift: { yaw: 0.012 },
    title: '一日光阴 · 朝暮轮转',
    text: '从拂晓到入夜浓缩成十二秒：日影扫过粉墙砖地，暮色四合时全园灯火与渔火齐亮。' },
  ...(DEMO_RAIN_CHAIN ? [
    { view: 'bridge', season: 'spring', time: 'dusk', weather: 'storm', dwell: 6.5,
      drift: { yaw: 0.010 },
      title: '春 · 一场雨',
      text: '先起风，再压暗，再落雨 —— 雨打荷叶，水面起涟漪，露天的人会自己回屋。天气是有因果的。' },
    { view: 'rainbow', season: 'spring', time: 'dusk', weather: 'afterrain', dwell: 7.0,
      drift: null,
      title: '雨过 · 天青',
      text: '雨停了，地面还湿、空气里还带着水；太阳在身后时，天边挂起一道虹。' },
  ] : [
    { view: 'bridge', season: 'spring', time: 'dusk', weather: 'drizzle', dwell: 6.0,
      drift: { yaw: 0.010 },
      title: '春 · 雨 · 石拱桥',
      text: '细雨时天光会变，水面起涟漪，露天的人会自己回屋。' },
  ]),
  { cam: { pos: [-14.5, 2.6, 6.5], target: [-19.8, 2.4, 4.2], minDist: 1.2 },
    doy: doyOf(2, 10), time: 'morning', weather: 'clear', dwell: 2.5,
    year: { from: doyOf(2, 10), days: 180, secs: 18, kind: 'peach' }, drift: null,
    title: '光阴 · 一树桃',
    text: '花苞、盛开、落英、新叶、青果、熟桃 —— 日子是按真实节气一天天走的。' },
  { cam: { pos: [39.5, 2.8, -6.8], target: [37.4, 1.45, -12.9], minDist: 2.0 },
    doy: doyOf(4, 20), hour: 15.0, weather: 'clear', swingKick: true, dwell: 6.5,
    drift: { yaw: 0.012 },
    title: '墙里秋千 · 花圃雅韵',
    text: '花圃深处，夫人与丫鬟并坐秋千架；粉墙漏窗作底，牡丹花境环绕左右。' },
  { cam: { pos: [40.0, 5.6, -7.5], target: [40.0, 0.3, -12.6], minDist: 1.2 },
    doy: doyOf(1, 25), time: 'noon', weather: 'clear', dwell: 2.5,
    year: { from: doyOf(1, 25), days: 360, secs: 24, kind: 'garden' }, drift: null,
    title: '光阴 · 花圃一年',
    text: '一畦一季：蜡梅、迎春、二月兰、牡丹、芍药、萱草、绣球、玉簪、秋海棠、菊、山茶……四季不空。' },
  { view: 'hero', season: 'summer', time: 'noon', weather: 'clear',
    seasonsPreview: true, dwell: 7.5, drift: null,
    title: '一纸四季 · 宣纸留影',
    text: '同一机位瞬间连拍春夏秋冬并置一纸 —— 随时可带走的数字园林文创。' },
  { view: 'meteor', season: 'autumn', time: 'night', weather: 'clear',
    meteor: true, dwell: 7.5, drift: null,
    title: '晴夜 · 流星雨',
    text: '秋夜天清，数道流星划破夜空 —— 四季晴夜各有不同的辐射点与天象。' },
  { view: 'fireworks', season: 'winter', time: 'night', weather: 'clear', festival: true, fireworks: true, dwell: 13.0,
    drift: null,
    title: '终章 · 上元灯火',
    text: '正月十五，满园灯火；第一发烟花会在夜空写出定制寄语。' },
  { view: 'fireworks', festival: true, fireworks: true, dwell: 10.0, credits: true, drift: null,
    title: '这座园子是怎么来的',
    text: '人定方向与审美，AI 写代码、建模、调光、写测试。程序化生成，无一张现成场景图；四季、昼夜、天气、节令都是算出来的。' },
];
export const DEMO_STEPS = demoStepFilter(_DEMO_RAW_STEPS).map((s, i) => s.credits ? s : { ...s, title: `${_cnIdx(i + 1)}、${s.title}` });
/* ── 光阴流转的字幕：日子 → 「3月5日 · 惊蛰 · 桃始华 · 桃花初绽」──
   节气按 SITE.year（2027）的北京日期算；花事从 12g 的花历通道里读（与画面上真正长出来的是同一组数）。 */
const PEACH_STAGE = (c) =>
  c.peachFruitShow > 0.05 ? (c.peachFruitRipe > 0.75 ? '水蜜桃熟' : c.peachFruitRipe > 0.2 ? '青桃泛红' : '青果渐大')
  : c.peachBlossomShow > 0.05 ? (c.peachBloomOpen < 0.6 && c.peachShow < 0.1 ? '花苞初绽' : c.peachBloomOpen >= 0.95 ? '桃花满枝' : '落英缤纷')
  : c.peachShow > 0.05 ? '新叶初展' : '枝上芽苞';
const GARDEN_NAMES = [['gardenWintersweet', '蜡梅'], ['gardenCamellia', '山茶'], ['gardenNarcissus', '水仙'], ['gardenJasmine', '迎春'],
  ['gardenOrycho', '二月兰'], ['gardenPeony', '牡丹'], ['gardenPaeonia', '芍药'], ['gardenHollyhock', '蜀葵'], ['gardenHydrangea', '绣球'],
  ['gardenDaylily', '萱草'], ['gardenHosta', '玉簪'], ['gardenBegonia', '秋海棠'], ['gardenMum', '菊'], ['gardenNandinaBerry', '南天竹果']];
export function yearLapseLabel(doy, kind = 'peach'){
  const { month, day } = dateOfDoy(doy);
  let term = '';
  try { const st = solarTermOf(bjMidnightMs(SITE.year, month, day) + 12 * 3600000); term = ` · ${st.name} · ${st.houText}`; } catch { /* 节气算不出就只写日子 */ }
  const c = phenoChannels(doy);
  let what;
  if (kind === 'garden'){
    const on = GARDEN_NAMES.filter(([k]) => (c[k] || 0) > 0.5).map(([, n]) => n);
    what = on.length ? on.slice(0, 4).join('、') : '书带草常绿';
  } else what = PEACH_STAGE(c);
  return `${month}月${day}日${term} · ${what}`;
}

const TOUR_CAPTIONS = {
  hero:     { title: '立峰 · 云根', text: '古人谓石为云之根 —— 池南水际一峰特置，配石矶底座与岸上题名「云根」。石上金刚鹦鹉是写意点景，并非江南本土鸟类。' },
  stele:    { title: '题名石 · 云根', text: '峰侧一块卧石半埋岸土，石面刻「云根」二字。云出石中，石即是根 —— 名字就写在石头上。' },
  /* 「观鱼」站（2026-10-13 · P0-4③ 增补）：锦鲤轨道中心的锚点取 06g-koi.js:29 左瓣 cx=-7.5/cz=0
     与右瓣 cx=7.5/cz=0 的中点 (0,3) —— 那是 11 条鱼 + 2 泳龟的 passages 一起经过的腰心。
     机位贴水（y=1.55，栏杆上沿视线），离注视点 8.4m；minDist 放开到 2.0（该处池宽裁得紧）。
     文案贴 06g 投喂的既有设定（点水面撒饵→鱼放弃轨道游来抢食）。 */
  koi:      { title: '观鱼', text: '池中锦鲤沿路线巡游，暖季还可见泳龟。按「鱼趣」向池中撒食，邻近的鱼会游来。' },
  /* 「匾联」站：前檐金柱的自拟题联与建模共用 HALL_COUPLET。 */
  plaque:   { title: '匾联', text: '檐下「' + SN.hall + '」匾额，前檐自拟题联：' + HALL_COUPLET.upper + '，' + HALL_COUPLET.lower + '。' },
  /* 「石拱桥」站：石拱桥在池东南跨水（04-buildings makeArchBridge，08-assemble 落位 (8.4,·,4.6)、
     rotation.y=π/2），桥心即拱顶。机位从**桥的东北上下游侧**取景，连同汀步（z≈5.6 线）一起入画。
     ⚠️ 这个站位刻意**不上桥**：巡游观鱼者的步行路径（实走到 z≥9.7 的南端引桥，见 :267-272 注释）
     用的就是"不上桥"这条约定，机位口径一致。minDist 2.0（桥心近水）。 */
  bridge:   { title: SN.bridge, text: '池东南石拱桥跨水，桥南接着一排汀步。拱顶起在水线上，绕桥走一圈，两侧水面各有一番景。' },
  /* 「石灯笼」站（2026-10-17 建、2026-10-18 改锚点）：anchor = 院外石板路第 2/3 对之间
     (35.6,·,18.6)（15-stable makeStableRoad ④ 的 10 盏布点）。旧文案里的池北岸
     (4.0,·,−3.8) 是搬迁前的锚点，已作废。
     文案贴既有设定：火袋四面开窗、火袋材质 lantern_glow 的 emissive 由模型自带
     （12d 灯火体系之外第一件自带发光的实体）⇒「入夜不必点烛」是事实，不是修辞。 */
  lantern:  { title: '石灯笼', text: '院外石板路旁的石灯笼是写意点景，形制不指认某个时代；入夜时火袋里的暖光由程序模拟。', note: '石灯笼在日本庭园里更常见；此处按江南园林的石灯意象放置，形制是写意的。' },
  /* 「主峰近观」站：与 hero 站互为远近两档。文案里的"水线与苔痕的层理"指 GLB 浅灰重导
     （3639b6f）后的石皮；"孔洞里存着雨"接 P0-4 的漏透率口径（±z 17.4% / +x 21.5%）。 */
  heroPeak: { title: '主峰近观', text: '贴近了看 —— 灰白的石皮上有水线与苔痕的层理，孔洞里存着雨。池南这一峰，越近越见骨。' },
  hall:     { title: SN.hall, text: '取意于拙政园远香堂的写意主厅，形制并非实景测绘复原；夏季可欣赏荷池对景。' },
  pavilion: { title: SN.pavilion, text: '借用荷风四面之名的写意水榭，位于池边；它不是实景中的湖心六角亭。' },
  overview: { title: '全园', text: '一池水院，建筑临水，假山作屏。园景取意于拙政园，并非对实景的逐处复原。' },
  stable:   { title: '马厩', text: '园墙外的马厩、马车和到访故事是写意叙事，不是拙政园实景；马的品种名来自资产标签。' },
  stableNear: { title: '厩内', text: '从院门近看写意马厩、马和马车；这些造型用于演绎到访故事，并非实景复原。' },
  flowerGarden: { title: '花圃', text: '马厩北侧的写意花圃：牡丹台居中、两侧花境随季节换色；花架秋千是叙事点景，并非拙政园实景。' },
  plumRed:  { title: '红梅', text: '切到约二月下旬的代表日，近看红梅；时段与允许的天气仍由你选择。' },
  plumYellow: { title: '腊梅', text: '切到约一月下旬的代表日，近看腊梅；时段与允许的天气仍由你选择。' },
  rainbow:  { title: '彩虹', text: '切到暮色与雨后初晴，观赏写意彩虹；彩虹位置为构图设计，不是实时天象计算。' },
  fireworks: { title: '烟花', text: '切至夜景欣赏烟花；节庆是可手动开启的演出，并非现场实况。' },
  meteor:   { title: '流星雨', text: '切至晴夜欣赏流星雨；方向借鉴四季流星雨，画面是演绎，并非当天的天象预报。' },
};
const SEASON_CAPTIONS = {
  spring: { title: '春 · 花信', text: '池边新芽渐长，桃花与紫藤相继点亮春景。' },
  summer: { title: '夏 · 荷风', text: '荷花渐盛，水榭临风，正是荷风四面时。' },
  autumn: { title: '秋 · 静水', text: '池岸渐有秋色，残荷与石峰映着一池静水。' },
  winter: { title: '冬 · 清景', text: '竹影与亭台收敛颜色，冬日园景更显清静。' },
};
/* 巡游清单（2026-10-13 · P0-4③ 增补）：
   原五站的顺序、机位、停留时长与字幕语义**一字不动**；新三站插在「题名石近观」与「远香堂」之间，
   让巡游从「题名石」接「观鱼 → 匾联 → 石拱桥」再收「远香堂 → 荷风四面 → 全园」，是一条顺水的带看线。
   不把梅 / 马厩 / 彩虹 / 流星雨 / 烟花这几个**情境机位**加进来：
     梅/马厩是**位置**机位（在园内的隐角，巡查幕上能看懂），但彩虹/流星雨/烟花是**场景**机位
     （要 雨后初晴 / 夜 / 夜 才有东西看）—— noon/summer/clear 的巡游里它们就是空景。 */
/* 2026-10-17 再补两站 ⇒ 10 站。顺序依据（地理顺水，不跳池）：
   hero(池南立峰) → stele(峰侧卧石) → koi(池腰 0,3) → lantern(院外石板路 35.6,18.6)
   → plaque(堂前 0,−5.7) → bridge(东南 8.4,4.6) → heroPeak(从桥上回望立峰近景)
   → hall → pavilion → overview。
   lantern 卡在 koi 与 plaque 之间：先出院门看一眼石灯，再折回堂前；
   ⚠️ 这两段飞行会**跨园墙**（墙高 4.5m），flyTo 的 wallArcPoint 会抬到墙顶 +1.6m，
      tour-guard 逐帧采样守"不穿墙"（2026-10-18 P1）。
   heroPeak 放在 bridge 之后、hall 之前：把"池南一峰"作为压轴大件收近景，再进远香堂。
   既有八站的相对顺序**一字未动**。 */
const TOUR_ORDER = ['hero', 'stele', 'koi', 'lantern', 'plaque', 'bridge', 'heroPeak', 'hall', 'pavilion', 'overview'];
/* 门禁用：把"巡游顺序 + 每站的字幕 + 对应机位"一次性交出去。
   tour-guard 需要逐站核对落位与字幕，而字幕标题与机位 label 并不总是同名
   （如 stele 的字幕叫「题名石 · 云根」、机位叫「云根近观」），所以由本模块给出映射，
   不让探针猜。 */
export function tourPlan(){
  return TOUR_ORDER.map(id => {
    const v = (VIEWPOINTS || []).find(x => x.id === id) || {};
    const c = TOUR_CAPTIONS[id] || {};
    return { id, label: v.label || '', title: c.title || '',
             pos: v.pos ? [v.pos.x, v.pos.y, v.pos.z] : null,
             target: v.target ? [v.target.x, v.target.y, v.target.z] : null };
  });
}
export const TOUR = { on: false, idx: 0, dwell: 6.0, wait: 0 };
let captionOwner = '';
export const captionEl = () => document.getElementById('caption');
/* ── 写意标注（2026-10-30 · 内容批次）────────────────────────────────────────
   有些件是**凭想象补的**（金刚鹦鹉产自中南美、三匹外国马种、石灯笼更近日本庭园），
   留着是对的（场景要生气），但没人回答过"它哪来的"。
   这里在字幕末尾补一行「写意处理：……」，**只在 `?notes=1` 时加** ——
   首次访问不该被考据说明打扰，懂行的人想看得自己开口要。
   文案的真值在 src/16b-artistic-note.js（那张表同时是可读的出处文档）。 */
let artisticNotesOn = null;
function showArtisticNotes(){
  if (artisticNotesOn === null){
    try { artisticNotesOn = /[?&]notes=1/.test(location.search); } catch { artisticNotesOn = false; }
  }
  return artisticNotesOn;
}
function setCaption(c, owner){
  const el = captionEl();
  if (!el || !c) return false;
  el.querySelector('b').textContent = c.title;
  let text = c.text;
  if (showArtisticNotes() && c.note) text += '\n写意处理：' + c.note;
  el.querySelector('span').textContent = text;
  captionOwner = owner;
  el.classList.add('show');
  return true;
}
export function showCaption(id, owner = 'manual'){
  /* 写意标注只在 `?notes=1` 时附在字幕末尾（见 setCaption 上方的说明）。
     注文案按机位 id 从 16b 那张表取；没登记就返回 null，不加也不兜底。 */
  const base = TOUR_CAPTIONS[id];
  if (!base) return setCaption(base, owner);
  const n = artisticNoteFor(id);
  return setCaption(n ? { ...base, note: n.text } : base, owner);
}
export function showSeasonCaption(season){
  return setCaption(SEASON_CAPTIONS[season], 'season-demo');
}
export function hideCaption(owner = null){
  if (owner && captionOwner && owner !== captionOwner) return false;
  const el = captionEl();
  captionOwner = '';
  if (el) el.classList.remove('show');
  return true;
}
export function tourStop(){
  TOUR.on = false; TOUR.wait = 0;
  cancelCamFly('tour');
  hideCaption('tour');
  syncTourBtn();
}
export function tourStart(){
  TOUR.on = true; TOUR.idx = 0; TOUR.wait = 0;
  stepTour();
}
function stepTour(){
  if (!TOUR.on) return;
  const id = TOUR_ORDER[TOUR.idx % TOUR_ORDER.length];
  showCaption(id, 'tour');
  gotoViewpoint(id, 1.4, 'tour');
  TOUR.wait = TOUR.dwell;      // 含飞行 1.4s：字幕边飞边读，站后纯停 ≈ dwell-1.4
  syncTourBtn();
}
function syncTourBtn(){
  const b = envEl && envEl.querySelector('button[data-act="tour"]');
  if (!b) return;
  b.classList.toggle('on', TOUR.on);
  b.setAttribute('aria-pressed', TOUR.on ? 'true' : 'false');
  b.textContent = TOUR.on ? '停■' : '巡游▸';
}
export function updateTour(dt){
  if (!TOUR.on) return;
  /* 飞行中不计时：等 CAM_FLY 落定再数停留，避免低帧机器上"还没飞到就切下一站" */
  if (CAM_FLY.on) return;
  TOUR.wait -= dt;
  if (TOUR.wait <= 0){ TOUR.idx++; stepTour(); }
}
/* 用户接管即停：拖拽/滚轮/触屏/导览按钮/键盘导览键 —— 但不明信片/音景按钮不截停。 */
export function tourUserTakeover(){
  if (TOUR.on) tourStop();
}

/* ── 演示动线的驱动（见 DEMO_STEPS 上方的长注释）──────────────────────────────
   `?demo=1` 才启动；启动时机由 11-loop 在收层之后调 demoMaybeAuto()。
   环境切换走 HOOKS.demoSetEnv（11-loop 注入 setEnv+settleEnv），本模块不静态 import 12-env
   —— 与 tourPlan / showCaption 同一条"08d 不反 import 12-env"的纪律，避免成环。 */
export function demoEnabled(){
  try { return /[?&]demo=1(?:&|#|$)/.test(location.search); } catch { return false; }
}
let _demoUserDrag = false;
const DEMO_DRIFT = demoDriftOn();
try {
  controls?.addEventListener?.('start', () => { _demoUserDrag = true; });
  controls?.addEventListener?.('end', () => { _demoUserDrag = false; });
} catch { /* node 单测无完整 controls */ }
const _Y_AXIS = new THREE.Vector3(0, 1, 0);
const _driftVec = new THREE.Vector3();

function demoBadge(on, text = ''){
  try {
    let el = document.getElementById('demoBadge');
    if (!on){ if (el) el.classList.remove('show'); return; }
    if (!el){
      el = document.createElement('div');
      el.id = 'demoBadge';
      document.body.appendChild(el);
    }
    el.innerHTML = text + '<i>←/→ 翻幕 · F 观众出字 · M 音景 · I 推演 · O 四联 · [ 长曝 · ] 步游</i>';
    el.classList.add('show');
  } catch { /* 无 DOM（node 单测） */ }
}

function demoApplyEnv(s){
  const fn = HOOKS.demoSetEnv;
  if (typeof fn === 'function') { try { fn(s); } catch { /* 环境切不动不拦演示 */ } }
}
/* 「观众出字」（F 键）：写完立刻跳到终章（若不在烟花站），下一发就是这几个字。 */
HOOKS.demoJumpFinale = () => {
  if (!DEMO.on) return;
  const cur = DEMO_STEPS[DEMO.idx];
  if (cur && cur.fireworks) return;
  const fi = DEMO_STEPS.findIndex(s => s.fireworks && !s.credits);
  if (fi >= 0){ DEMO.idx = fi; DEMO.pending = null; DEMO.awaitT = 0; demoStep(); }
};
HOOKS.demoJumpReveal = () => {
  if (!DEMO.on) return;
  const ri = DEMO_STEPS.findIndex(s => s.reveal);
  if (ri >= 0){ DEMO.idx = ri; DEMO.pending = null; DEMO.awaitT = 0; demoStep(); }
};
function demoStep(){
  if (!DEMO.on) return;
  const s = DEMO_STEPS[DEMO.idx];
  if (!s){ demoStop(true); return; }
  HOOKS.demoRevealSet?.(0);
  HOOKS.demoHideFrame?.();
  HOOKS.demoLapseEnd?.();                       // 翻站时上一站若在光阴流转中，先收尾（polish22）
  demoApplyEnv(s);
  if (s.swingKick) HOOKS.demoSwingKick?.();
  if (s.reveal) HOOKS.demoRevealSet?.(1);
  /* 字幕复用同一套（setCaption 是模块内的），owner 用 'demo' —— 与 tour/season 互不踩 */
  const initCap = s.reveal ? { title: REVEAL_CAPTIONS[0][0], text: REVEAL_CAPTIONS[0][1] }
    : s.day ? { title: s.title, text: dayLapseLabel(s.day.from) }
    : s.year ? { title: s.title, text: yearLapseLabel(s.year.from, s.year.kind) }
    : { title: s.title, text: (s.today && DEMO_TODAY ? demoTodayLine() : '') + s.text };
  setCaption(initCap, 'demo');
  demoCredits(!!s.credits);
  demoBadge(true, `第 ${DEMO.idx + 1} / ${DEMO_STEPS.length} 幕 · ${s.title}`);
  if (s.cam) flyTo(new THREE.Vector3(...s.cam.pos), new THREE.Vector3(...s.cam.target), 1.6, s.cam.minDist || CAM_MIN_DIST, 'demo');
  else if (s.view) gotoViewpoint(s.view, 1.4, 'demo');
  DEMO.year = s.year ? { t: 0, last: Math.round(s.year.from), label: '' } : null;
  DEMO.day = s.day ? { t: 0, from: s.day.from, to: s.day.to, secs: s.day.secs, lastH: -999, label: '' } : null;
  DEMO.reveal = s.reveal ? { t: 0, secs: s.reveal.secs, beat: 1 } : null;
  DEMO.bait = s.autoBait ? [{ at: 0.6, x: 0, z: 3.0, done: false }, { at: 2.4, x: -1.2, z: 3.4, done: false }] : null;
  DEMO.seasonsPreview = !!s.seasonsPreview;
  DEMO.seasonsShown = false;
  DEMO.stayT = 0;
  DEMO.driftPhase = 0;
  DEMO.wait = s.dwell;
  DEMO.pending = s.awaitVisit || null;
  /* 站号/总数写进按钮，讲的人一眼知道还剩几站 */
  const b = envEl && envEl.querySelector('button[data-act="tour"]');
  if (b) b.textContent = `演示 ${DEMO.idx + 1}/${DEMO_STEPS.length} ■`;
}
/* ⚠️ 2026-12-10 修：原版 demoStart 是 toggle（`if (DEMO.on) { demoStop(); return; }`），
   自动启动那次若被走到两遍就会"启动 → 自杀"。实测正是这样：`?demo=1` 开园后
   demoState 报 on:true / idx:0 / 七站一站没走（outputs/_diag/demo-check-20261210.mjs）。
   现在拆成两个语义：
     · demoStart()  —— **幂等启动**（自动启动用它；已在演就不重来，绝不反向停止）
     · demoToggle() —— 按钮/控制台用（按一次开、再按一次停） */
/* 片尾卡（polish21）：在字幕之上加一张"版心"——数字不写死（会过期），只讲做法。样式见 index.html #demoCredits。 */
function demoCredits(on){
  try {
    let el = document.getElementById('demoCredits');
    if (!on){ if (el) el.classList.remove('show'); return; }
    if (!el){
      el = document.createElement('div'); el.id = 'demoCredits';
      el.innerHTML = '<b>拙政 · 远香</b><span>一座用 AI 写出来的园子</span>' +
        '<i>Three.js 程序化建模 · 四季物候 · 二十四节气 · 人物与马的自动演出 · 上百道自动检查</i>';
      /* 2026-12-16 复核 · WOW：给中下 AI 认知的观众一个"量"的锚点（天数现算，其余为快照；?demostats=0 关） */
      const stats = demoStatsLine(Date.now());
      if (stats){ const q = document.createElement('q'); q.className = 'demo-stats'; q.textContent = stats; el.appendChild(q); }
      /* polish22 · WOW②：片尾钤一方朱印，印文取 `?fw=`（与烟花写的同一组字），缺省「拙政」。?demoseal=0 不钤（?seal= 已是明信片印文，不复用）。 */
      const seal = demoSealChars();
      if (seal.length){
        const u = document.createElement('u'); u.className = 'demo-seal n' + seal.length; u.setAttribute('aria-label', '印：' + seal.join(''));
        for (const ch of sealOrder(seal)){ const e = document.createElement('em'); e.textContent = ch; u.appendChild(e); }
        el.appendChild(u);
      }
      document.body.appendChild(el);
    }
    el.classList.add('show');
  } catch { /* 无 DOM（node 单测） */ }
}
/* 讲者控制（polish21）：`&hold=1` = 每站停住不自动走，翻页笔 / 方向键翻站（PageDown·→ 下一站，PageUp·← 上一站）。
   不带 hold 时翻页键同样可用（提前跳站）。 */
export function demoHold(){
  try { return /[?&]hold=1(?:&|#|$)/.test(location.search); } catch { return false; }
}
export function demoJump(d){
  if (!DEMO.on) return false;
  const n = Math.max(0, Math.min(DEMO_STEPS.length - 1, DEMO.idx + d));
  if (n === DEMO.idx) return false;
  DEMO.idx = n; DEMO.pending = null; DEMO.awaitT = 0;
  demoStep();
  return true;
}
let _demoKeys = false;
/* 讲者按键（Esc 停 / PageDown·→ 下一站 / PageUp·← 上一站）：原来只在 `?demo=1` 时挂；
   polish22 起面板「导赏」也能开演示，于是第一次开演时挂一次（只在演示进行中生效）。 */
function demoKeysOnce(){
  if (_demoKeys) return; _demoKeys = true;
  try {
    addEventListener('keydown', (e) => {
      const cinemaOn = DEMO.on || document.body.classList.contains('demo-on');
      if (!cinemaOn) return;
      if (e.key === 'Escape'){ e.preventDefault(); demoStop(); }
      else if (DEMO.on && (e.key === 'PageDown' || e.key === 'ArrowRight')){ e.preventDefault(); demoJump(1); }
      else if (DEMO.on && (e.key === 'PageUp' || e.key === 'ArrowLeft')){ e.preventDefault(); demoJump(-1); }
    });
  } catch { /* 无 window（node 单测）就不挂 */ }
}
export function demoStart(){
  if (DEMO.on) return;                     // 幂等：已在演就不动它
  demoKeysOnce();
  DEMO.on = true; DEMO.idx = 0; DEMO.wait = 0; DEMO.pending = null; DEMO.awaitT = 0;
  try { document.body.classList.add('demo-on'); } catch { /* node */ }
  if (TOUR.on) tourStop();                 // 与巡游互斥（两套都在飞相机会打架）
  HOOKS.demoEnsureSound?.();
  demoStep();
}
export function demoToggle(){
  if (DEMO.on) demoStop(); else demoStart();
}
export function demoStop(done = false){
  DEMO.on = false; DEMO.wait = 0; DEMO.pending = null;
  DEMO.year = null; DEMO.day = null; DEMO.reveal = null; DEMO.bait = null; DEMO.seasonsPreview = false;
  HOOKS.demoLapseEnd?.();
  HOOKS.demoRevealSet?.(0);
  HOOKS.demoHideFrame?.();
  /* 演完（done）：终章的烟花与片尾留在画面上，讲的人收尾时背景还亮着；手动停：全部收掉。 */
  if (!done){
    hideCaption('demo');
    demoCredits(false);
    demoBadge(false);
    try { document.body.classList.remove('demo-on'); } catch { /* node */ }
    try { HOOKS.demoCleanup?.(); } catch { /* 收不动不拦 */ }
  } else {
    demoBadge(true, '演毕 · 按 Esc 退出影院模式');
  }
  if (!done) cancelCamFly('demo');
  const b = envEl && envEl.querySelector('button[data-act="tour"]');
  if (b){
    b.textContent = b.classList.contains('on') ? '停■' : '巡游▸';
    b.classList.toggle('on', TOUR.on);
  }
}
/** 收层之后自动开演（只在 `?demo=1` 时）。 */
export function demoMaybeAuto(){
  if (!demoEnabled()) return false;
  /* Esc 停演示：步行模块的 Esc 只管步行态（11a:188），演示不在那条链上，单独挂一个。
     只在 `?demo=1` 时挂 —— 别人的页面上不凭空多一个键盘监听。 */
  demoKeysOnce();                          // 按键挂法与面板开演同一份（polish22 收拢）
  demoStart();
  return true;
}
export function updateDemo(dt){
  if (!DEMO.on) return;
  /* 飞行中不计时：与巡游同一条判据（低帧机器上"还没飞到就切下一站"） */
  if (CAM_FLY.on) return;
  const st = DEMO_STEPS[DEMO.idx];
  /* 停站电影呼吸运镜（不触发用户交互中断；仅在无用户拖拽且非减弱动效/无头探针下轻微摆动） */
  if (st && st.drift && st.drift.yaw && DEMO_DRIFT && !_demoUserDrag && !MOTION.reduced && !PROBE_DRIVEN){
    DEMO.driftPhase = (DEMO.driftPhase || 0) + dt * 0.35;
    const ang = st.drift.yaw * Math.cos(DEMO.driftPhase) * dt;
    _driftVec.copy(camera.position).sub(controls.target).applyAxisAngle(_Y_AXIS, ang);
    camera.position.copy(controls.target).add(_driftVec);
  }
  DEMO.stayT = (DEMO.stayT || 0) + dt;
  /* 造园推演预热（2026-12-16 复核）：线框要为每份几何现建边索引、素模要编译新着色器 —— 第一次切到第 1 拍会卡一下，
     恰好落在飞往推演机位的途中。改在开场站停稳 2 秒后、画面静止时离屏预热一次。?revealwarm=0 关。 */
  if (DEMO.idx === 0 && DEMO.stayT >= 2.0 && DEMO_STEPS.some(x => x.reveal)) HOOKS.demoRevealPrewarm?.();
  /* 自动撒饵（观鱼站） */
  if (DEMO.bait){
    for (const b of DEMO.bait){
      if (!b.done && DEMO.stayT >= b.at){ b.done = true; HOOKS.demoBait?.(b.x, b.z); }
    }
  }
  /* 四季四联宣纸画框自动弹出 */
  if (DEMO.seasonsPreview && !DEMO.seasonsShown && DEMO.stayT >= 0.8){
    DEMO.seasonsShown = true;
    HOOKS.demoShowFrame?.('seasons');
  }
  /* 依赖到访相位的站（第 5 站"看主客奉茶"）：等到那一刻再开始倒数。
     到访是随机开演的，所以这里给一个上限 —— 等不到也照常往下走，只是没有"活的"画面。 */
  if (DEMO.pending){
    const ph = HOOKS.demoVisitPhase ? HOOKS.demoVisitPhase() : '';
    if (DEMO.pending.includes(ph)) DEMO.pending = null;
    else {
      DEMO.wait = Math.min(DEMO.wait, 0.1);   // 卡住不倒计时
      DEMO.awaitT = (DEMO.awaitT || 0) + dt;
      if (DEMO.awaitT > 25){ DEMO.awaitT = 0; DEMO.pending = null; }   // 25s 等不到就放行
      return;
    }
  }
  DEMO.awaitT = 0;
  /* 造园推演：12 秒 4 拍逐层点亮（线框 → 素模 → 赋彩 → 活水），走完再停 dwell */
  const R = DEMO.reveal;
  if (st && st.reveal && R && R.t < R.secs){
    R.t = Math.min(R.secs, R.t + dt);
    const beat = Math.min(4, Math.floor((R.t / R.secs) * 4) + 1);
    if (beat !== R.beat){
      R.beat = beat;
      HOOKS.demoRevealSet?.(beat === 4 ? 0 : beat);
      const [ct, cx] = REVEAL_CAPTIONS[beat - 1];
      setCaption({ title: ct, text: cx }, 'demo');
    }
    return;
  }
  /* 一日光阴：12 秒走完 24 小时朝暮轮转 */
  const D = DEMO.day;
  if (st && st.day && D && D.t < D.secs){
    D.t = Math.min(D.secs, D.t + dt);
    const k = D.t / D.secs, e = k * k * (3 - 2 * k) * 0.2 + k * 0.8;
    const hour = D.from + e * (D.to - D.from);
    if (Math.abs(hour - D.lastH) >= 0.08 || D.t >= D.secs){
      D.lastH = hour;
      HOOKS.demoSetHour?.(hour, 0.16);
      const lab = dayLapseLabel(hour);
      if (lab !== D.label){ D.label = lab; setCaption({ title: st.title, text: lab }, 'demo'); }
    }
    if (D.t >= D.secs) HOOKS.demoLapseEnd?.();
    return;
  }
  /* 光阴流转：先把日子走完，再开始倒数 dwell */
  const Y = DEMO.year;
  if (st && st.year && Y && Y.t < Y.secs){
    Y.t = Math.min(Y.secs, Y.t + dt);
    const k = Y.t / st.year.secs, e = k * k * (3 - 2 * k) * 0.25 + k * 0.75;   // 头尾略缓
    const doy = Math.round(st.year.from + e * st.year.days);
    if (doy !== Y.last){
      Y.last = doy;
      HOOKS.demoSetDoy?.(((doy - 1) % 365 + 365) % 365 + 1, 0.2);
      const lab = yearLapseLabel(doy, st.year.kind);
      if (lab !== Y.label){ Y.label = lab; setCaption({ title: st.title, text: lab }, 'demo'); }
    }
    if (Y.t >= st.year.secs) HOOKS.demoLapseEnd?.();   // 日子走完：关阴影节流、补当日一张（polish22）
    return;
  }
  if (demoHold()) return;                       // 讲者控制：停在本站，等翻页
  DEMO.wait -= dt;
  if (DEMO.wait <= 0){ DEMO.idx++; demoStep(); }
}
