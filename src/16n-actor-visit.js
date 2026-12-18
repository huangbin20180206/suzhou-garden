// 16n-actor-visit.js — 2026-12-18 硬化批三十五：自 16-actors.js 原样搬出（逐行原文，16 个声明行只补 export 前缀，表体与注释逐字节未改）。
// 内容：到访导演层的「状态 + 航点常量」簇（纯声明，无每帧逻辑）——
//   · VISIT_POLICY：礼仪三段（porter/tea/groomTake）与走回去 walkback 的开关（?etiquette=0 / ?walkback=0 关）。
//   · VISIT：到访状态机对象（phase/t/rite/path/tourS/…），preshape 一次铺齐 14 个后长键防隐藏类分裂。
//   · CARRY / TOUR / VISCAR：马车驶入驶离与停位常量、游园环线节奏、马车/马夫子状态机（与 VISIT.phase 并行）。
//   · _tourPath（私有）+ buildTourPath()：惰性构建游园环线（HOOKS.walkRoute 延迟绑定；HOST_GREET_PTS/pathTable 在调用时已求值）。
//   · 航点表：HOST_GREET_OUT_PTS / MEET_PAIR_PTS / TOUR_OUT_PTS / GUEST_BACK_PTS / QIN_STAND / HOST_PAVILION_PTS / ENTER_PTS / EXIT_PTS / ESCORT / RITE_PTS。
//   · RITE：礼仪段子状态（马夫接马 g / 门房迎客 b）。
// 为什么切出去：这一簇只吃只读常量与共享基座（00-config HOOKS；16a preshape；16e WALK_K/HOST_GREET_PTS；16k PAIR/pathTable；16l MEET_HOST），
//   不读写演员记录；16-actors 的 tickCarriage / tickVisit / tickRiteBoy / tickRiteGroom / resetVisit / homing* / advance 等只读它们（导入绑定）。
//   依赖单向：本模块不 import 16-actors。hooks.mjs 的 EXTRA 仍把 VISIT/VISCAR/RITE 以 __VISIT/__VISCAR/__RITE 再导出（16-actors 作用域里的 import 绑定可被 export 子句转出）。
import { HOOKS } from './00-config.js';
import { preshape } from './16a-actor-props.js';
import { WALK_K, HOST_GREET_PTS } from './16e-actor-defs.js';
import { PAIR, pathTable } from './16k-actor-pair.js';
import { MEET_HOST } from './16l-actor-car.js';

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
export const VISIT = {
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
export const CARRY = {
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
export function buildTourPath(){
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
export const TOUR = { speed: 0.62 * WALK_K, gap: 0.95 };

/* 马车/马夫的子状态机（与 VISIT.phase 并行：主人回堂与客人上车是两件事）。 */
export const VISCAR = {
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

/* ── 院门外迎客 / 送客（2026-10-29 · 老黄）──────────────────────────────────────
   "客人在下车的同时主人就从主堂门口走到院子的正门外（石狮子旁边）恭候客人，
    两人见面作揖后继续原来的设计路线；送客也送到院子正门外，作揖并挥手，
    最后主人返回凉亭站在抚琴人旁边听琴。"
   石狮在 (±2.55, 23.25)、门前铺装平台 x∈[−2,2] / z∈[23.10,24.55]（实测台面 −0.36~−0.28），
   所以两个见面点都落在平台上、狮子内侧，不会踩到狮子或挡在门洞正中。 */
/* 主人出迎：原 S2 路线 + 穿月洞门（洞口半径 1.62、门槛顶 0.22）到门外 */
export const HOST_GREET_OUT_PTS = [...HOST_GREET_PTS, [0, 21.2], [0, 22.5], MEET_HOST];
/* 门外作揖后并排进园：从平台起步穿月洞门，再并回原并排线（PAIR.pts 起点 = 门内 (0,19.75)） */
export const MEET_PAIR_PTS = [[0, 23.90], [0, 22.50], [0, 21.10], ...PAIR.pts];
/* 游园末段：从门内走到门外平台（主人在前、客人跟 0.95m）—— 送客礼改在石狮旁 */
export const TOUR_OUT_PTS = [[0, 21.2], [0, 22.6], [0, 23.9], [-0.85, 24.55]];
/* 送走客人：从门外平台沿石板路回马车（原 GUEST_HOME 是从门内出发的） */
export const GUEST_BACK_PTS = [[1.30, 24.40], [0.60, 25.60],
  [3.0, 26.0], [10.0, 26.4], [22.0, 27.2], [30.0, 26.2], [34.4, 21.8],
  [37.4, 16.5], [39.2, 10.5], [39.80, 8.60], [40.90, 6.60], [41.50, 5.40], [41.20, 4.20]];
/* 送走客人后回水榭听琴：门外 → 月洞门 → 池南/假山东侧 → 廊道南端 →
   水榭南侧新建的门洞（04-buildings 的 DOOR）→ 抚琴人旁边。
   ⚠️ 水榭台面 0.62、门外地面约 −0.19 ⇒ 台阶四级（0.49/0.33/0.17/0.01），
      航点按**每级踏面中心**排，踏面采样才取得到真实高度。 */
export const QIN_STAND = [14.60, 9.05];
export const HOST_PAVILION_PTS = [[0, 23.40], [0, 22.50], [0, 21.20], [2.0, 19.9], [5.0, 19.8],
  [9.0, 19.6], [12.5, 18.8], [13.5, 17.0], [13.3, 15.0], [12.5, 13.8],
  [13.6, 13.5], [14.2, 12.48], [14.2, 12.22], [14.2, 11.96], [14.2, 11.70],
  [14.2, 11.25], [14.2, 10.6], [14.2, 9.95], [14.45, 9.30], QIN_STAND];

export const ENTER_PTS = {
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
export const EXIT_PTS = {
  host: [...ENTER_PTS.host].reverse(),
  guest: [...ENTER_PTS.guest].reverse(),
};
export const ESCORT = {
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
export const RITE_PTS = {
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
export const RITE = { g: 'off', gt: 0, home: null, tiePt: null, replanAt: 0, bucketPt: null, bucketY: 0, bucket: null,
               b: 'off', bt: 0 };
