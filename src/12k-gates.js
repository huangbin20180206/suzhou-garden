// 12k-gates.js — 叠加特效的统一门控 / 自然节拍门控 / 余韵状态机（2026-12-18 硬化批十二，从 12a-presets.js 原 L975–1430 原样搬出，逐字节未改）。
//
// 为什么单独成文件：水面波光/池底焦散、萤火虫、蛛网晨露、鱼跃、脚步与环境声、漫游镜头余韵 —— 这一整簇是
//   「只读参数集 p 的连续量、不读 ENV、不碰 THREE」的门控纯函数与一个状态机小件；连同 composeEnv 之前上移的
//   三个纯数学小件（_clamp01 / _sstep / sunAltDeg，原 L686–692）一起搬家，本文件零 import、可 node 直接单测。
// 依赖方向：12a-presets → 本模块（零依赖），无环；原导出名仍一律经 12a 门面转出，调用方零改动。
// 门面约束：12a 只 import 后 export 同一批绑定（sunAltDeg + 29 个门控名）；_clamp01 / _sstep 仅 12a 内部使用，不转出。
export const _clamp01 = v => Math.max(0, Math.min(1, v));
export const _sstep = (a, b, x) => { const t = _clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };
/* 太阳仰角（度）：p.sunPos 在真实太阳模式下是真实方向（可在地平线下）；旧模式是预设主光位置。 */
export function sunAltDeg(p){
  const s = p.sunPos, l = Math.hypot(s[0], s[1], s[2]) || 1;
  return Math.asin(Math.max(-1, Math.min(1, s[1] / l))) * 180 / Math.PI;
}

/* ══ 叠加特效的统一门控（2026-11-23 · 视觉打磨批次 1）════════════════════════════════
   为什么集中到这里：近期十来个特效各自在 12-env / 11-loop / 着色器里拿 ENV.cur 的几个键现算门控，
   互相不知道对方 —— 扫"时段 × 天气 × 季节"全组合（probe/env-blend-unit.mjs，纯 node）查出四处穿帮：
     ① 银河直接吃 uStarAmount = 星量 × (1 − 云量×0.85)：薄雾夜云量 0.30 ⇒ 银河 0.745 满挂在雾里，
        暴雨夜 0.15、雪夜 0.20 也还在（02-scene 的注释写的是"阴/雨/雪=0"，与实际不符）；
     ② 方位余辉 / 云受光只乘 (1−diskFade)、不看太阳在不在地平线上：真实太阳模式的晴夜，太阳在
        地平线下 −50°，余辉仍按它的方位把夜空抬 0.22×lum(夜 sunDisk 0xDCE6F8)≈0.17（夜天地平线
        本身线性亮度才 0.02~0.07），太阳方位那半边夜空被烘亮一大截；
     ③ 池底焦散借用水面波光的 uSunVis —— 9d67ccc 给 uSunVis 加了晨暮低档 0.35 后，焦散在
        仰角 3°~31° 也开着（0.30×0.35=0.105），与焦散自己"晨/暮自动归零"的设计相悖；
     ④ 云影：暴雨 diskFade 0.85 ⇒ 门 0.15 > 0.03 仍开（0.027），薄雾/雪也开着（这几种天气 shadowK=0，
        连硬影都没有，哪来云影）；日落后太阳在 −2°~−4° 时云影还在扫；门槛 0.03 处一步跳 0→0.0137；
     ⑤ 堂内暖光透窗吃 lamp：真实太阳模式下午取"暮"预设（lamp 0.25）按正午度混，春 14:50 仰角 44°
        就 >0.05，16:45 仰角 20° 已到 0.1375 —— 大太阳下窗纸在发光。
   全部只依赖**参数集里本来就随过渡缓动的连续量**（starAmount / cloudAmount / diskFade / shadowK /
   dayK / sunPos / lamp），所以门控本身也连续，切天气、拖时辰不会出现新的硬切。
   ⚠️ 纯函数：不读 ENV、不碰 THREE（p 里的 Color 只读不写），node 单测直接 import。 */
/* _clamp01 / _sstep / sunAltDeg 已上移 composeEnv 之前（见该处注释），原处只留指针。 */
/* 水面：波光（uSunVis，口径与 9d67ccc 一字不变）与池底焦散（只取正午段，即 9d67ccc 之前的旧口径）。
   sdY = 水面所用太阳方向的 y（真实太阳模式取真实太阳，旧模式取主光，见 applyEnv）。 */
export function waterSunGates(sdY, p){
  const nightness = _clamp01(p.starAmount || 0);
  const dayW  = 1.0 - _clamp01((nightness - 0.05) / 0.25);            // 昼 1 → 夜 0
  const noonC = _clamp01((sdY - 0.52) / 0.20);                        // 正午段：0.72≧ 全亮
  const lowC  = _clamp01((sdY - 0.05) / 0.15) * 0.35;                 // 低仰角段：封顶 0.35
  const clear = _clamp01((0.82 - (p.cloudAmount || 0)) / 0.34);       // 云 ≤0.48 全亮，≥0.82 关
  /* 焦散另乘 shadowK：焦散与硬影同一个物理前提（直射光），薄雾 / 雪 / 细雨 shadowK=0 时
     （薄雾云量只有 0.30，clear 门照开）正午焦散原本满档 —— 雾里没有影子、池底却晃光斑。
     波光不乘 shadowK（雾里日轮留 30%，水面一点亮闪是旧观感）。
     雾 / 湿度收波光（2026-11-26 · 场景打造批）：薄雾云量只有 0.30 ⇒ clear 门全开，正午波光 1.0 —— 比夏晴正午
     （云 0.58，0.706）还亮，雾天水面白闪一片。现按"雾 + 空气含水量"取 hazeK =
     max(smoothstep(0.10, 0.70, diskFade), smoothstep(0.55, 0.80, H))，波光 × (1 − 0.6·hazeK)：
       · 薄雾（diskFade 0.70、H 0.70~0.80）⇒ ×0.40（正午 1.0 → 0.40，仍有一点被雾裹住的亮）；
       · 晴 / 雨后 / 雪霁 diskFade ≤0.02、H ≤0.57（晨湿最高处）⇒ hazeK ≤0.01，观感不变（9d67ccc 的暮金波光保住）；
       · 阴雨雪 clear 门本就 0。焦散同乘（守"焦散 ≤ 波光"；薄雾 shadowK=0 本就为 0）。 */
  const sk = p.shadowK === undefined ? 1 : p.shadowK;
  const _hw = _clamp01(p.humidW ?? HUMID_DEFAULT), _ht = _clamp01(p.dawnHumid || 0);
  const hazeK = Math.max(_sstep(0.10, 0.70, p.diskFade || 0), _sstep(0.55, 0.80, 1 - (1 - _hw) * (1 - _ht)));
  const hz = 1 - 0.6 * hazeK;
  return { sunVis: dayW * Math.max(noonC, lowC) * clear * hz, caustic: dayW * noonC * clear * sk * hz };
}
/* out（可选，2026-11-24 · 第 5 批）：11-loop 每帧读一次云影门，给复用对象就零分配；不给仍返回新对象。 */
export function fxGates(p, out, hour, season){
  const dayK = _clamp01(p.dayK ?? (1 - (p.starAmount || 0)));
  const alt = sunAltDeg(p);
  const df = p.diskFade || 0;
  /* ① 银河：在星量（已含云遮）之上再按 diskFade 收 —— diskFade 是"天上的光点被遮掉多少"的现成量：
     晴 0 / 雨后 0.02 / 雪霁 0 照常；薄雾 0.70、暴雨 0.85、雪 0.90、细雨 1.0 ⇒ 0。线性收、随天气缓动。
     ①b 星点（2026-11-26 · 场景打造批）：原先只按云量打折 ⇒ 薄雾夜（云 0.30）星点 0.745，比晴夜（云 0.50）的
     0.532 还亮 —— 雾里星更多，反了。改按空气含水量 H（airHumidity，与远山谷雾 / 倒影蒙化同一个量）收：
     × (1 − 0.70·smoothstep(0.45, 0.72, H))。实测各天气夜 H：雪霁 0.16 / 晴 0.30 / 雨后 0.34 / 雪 0.45 /
     细雨 0.56~0.60 / 阴 0.57 / 暴雨 0.65 / 薄雾·雷雨 0.70 ⇒ 晴类三种与雪子夜一字不变（H≤0.45；黎明晨湿让晴类 H 略过 0.45，星点绝对差 ≤0.017，星本就在退），
     薄雾 0.745 → 0.23（仍有疏星，低于晴夜），阴雨本就 0.15 再收一截。随天气缓动（H 来自 humidW / dawnHumid 连续量）。
     ⚠️ 夜空门（night-sky-guard）的星闪判据压在晴夜上，晴夜值不变；薄雾夜星点变暗需人眼复核。 */
  const starVis = (p.starAmount || 0) * Math.max(0, 1 - (p.cloudAmount || 0) * 0.85);
  const _hw = _clamp01(p.humidW ?? HUMID_DEFAULT), _ht = _clamp01(p.dawnHumid || 0);
  const starPts = starVis * (1 - 0.70 * _sstep(0.45, 0.72, 1 - (1 - _hw) * (1 - _ht)));
  const milkyWay = starVis * _clamp01(1 - df / 0.4);
  /* ② 余辉 / 云受光：直接取白天度 dayK（真实太阳 = smoothstep(−9°, 4°, 仰角)；旧模式 = 1−星量）。
     日落时（0°）0.78、民用晨昏（≈ −5°）0.22、−9° 归零；仰角 ≥4° 恒 1 ⇒ 白天观感一字不变。
     不再套 smoothstep 收窄：那样过渡压到 ~25 分钟，3 分钟一步跳 0.19（单测实测）。 */
  const sunGlow = dayK;
  /* ④ 云影：原门 云量×(1−diskFade)×(1−星量×1.4) 之上补三条：
     · × shadowK —— 薄雾/雪/细雨/阴霾/雷雨 shadowK=0（漫射光，无硬影），云影同理归零；
     · × (1 − smoothstep(0.60, 0.85, diskFade)) —— 暴雨 shadowK 仍 1（见表头），按"日轮被遮 85%"收掉；
     · × smoothstep(0°, 10°, 仰角) × 白天度 —— 日落后太阳在地平线下不再投云影（旧模式夜里主光是月亮替身，
       仰角高，但那时星量项已把门收为 0）。坡宽 10°（≈45 分钟）：4° 时 3 分钟一步跳 0.028；
       真实太阳"晨"锚点正是 10° ⇒ 锚点值不变。
     原 `gate > 0.03 ? 0.18×gate : 0` 在 0.03 处一步跳 0.0054（暮色里实测 0.0137→0 一帧切），
     改成 smoothstep 软起：零点仍严格为 0（10-post 的 uCloudShadeAmt>0 分支照旧整段跳过）。 */
  const cs = (p.cloudAmount || 0) * (1 - df) * (1 - Math.min(1, (p.starAmount || 0) * 1.4))
           * (p.shadowK === undefined ? 1 : p.shadowK) * (1 - _sstep(0.60, 0.85, df))
           * _sstep(0, 10, alt) * dayK;
  const cloudShade = 0.18 * cs * _sstep(0.0, 0.08, cs);
  /* ⑤ 堂内暖光 = lamp × 0.55。日高门控只做一次 —— 在 composeEnv 末尾的 lamp 上（仰角 12°→22° 收掉，
     白天度为 0 的夜里不收，阴暗天气不收）。
     ⚠️ 2026-11-26 复核：这里原先再乘一次 (1 − dayK·smoothstep(12,22,仰角))，而 lamp 已压过同一道门 ⇒
     平方衰减（夏晴 17:30 窗暖 0.018，单次门应为 0.053）。锚点不变：真实太阳暮锚点 = 7°（<12°，门 1）
     ⇒ 0.1375；夜 dayK=0 ⇒ 0.55；旧模式暮锚点 13.3° 保留 ~98%（原平方门 ~96%）。
     阴雨雪天白天 lamp 不压（灯笼照亮），窗暖随之同亮 —— 两者从此同一口径。 */
  const hallWarm = (p.lamp || 0) * 0.55;
  const o = out || {};
  o.milkyWay = milkyWay; o.sunGlow = sunGlow; o.cloudShade = cloudShade; o.hallWarm = hallWarm; o.starPts = starPts;
  /* ⑥ 晨露蛛网（2026-11-27）：不给 hour 的调用方（12-env 的旧口径）恒 0。 */
  o.dewWeb = typeof hour === 'number' ? dewWebGate(p, hour, season) : 0;
  return o;
}

/* 晨露蛛网门（2026-11-27 · 场景批）：晨 5:30~8:30（两端各 ~0.8h 软边）× 空气含水量
   H = 1−(1−humidW)(1−dawnHumid) 过 0.36~0.48（晴晨约 6:00 起、雾/阴晨整段满）× 非雨非雪 × 非冬。
   实测 H：晴 7:00 0.50、雨后 0.53、阴 0.70、薄雾 0.79；雨/雪天按 rain/snowAmount 软收到 0。 */
export function dewWebGate(p, hour, season){
  if (season === 'winter') return 0;
  const h = ((hour % 24) + 24) % 24;
  const morn = _sstep(5.1, 5.9, h) * (1 - _sstep(8.1, 8.9, h));
  if (morn <= 0) return 0;
  const H = 1 - (1 - _clamp01(p.humidW ?? HUMID_DEFAULT)) * (1 - _clamp01(p.dawnHumid || 0));
  const dry = (1 - _sstep(0.02, 0.10, p.rainAmount || 0)) * (1 - _sstep(0.02, 0.10, p.snowAmount || 0));
  return morn * _sstep(0.36, 0.48, H) * dry;
}

/* 蛛网布点（纯函数，确定性）：每张网 = 放射丝 + 螺旋横丝 + 3 根挂丝；露珠撒在横丝上（少量在放射丝）。
   spec：{ c:[x,y,z], n:[nx,0,nz] 网面法线（水平）, r 半径, seed }。返回世界坐标的线段端点与露珠位置/大小/相位。 */
export function dewWebLayout(specs, mkRng){
  const lines = [], beads = [], size = [], ph = [];
  for (const sp of specs){
    const rng = mkRng(sp.seed);
    const [cx, cy, cz] = sp.c, nl = Math.hypot(sp.n[0], sp.n[2]) || 1;
    const ux = -sp.n[2] / nl, uz = sp.n[0] / nl;             // 网面内水平轴；竖轴 = +y
    const P = (a, r) => [cx + Math.cos(a) * r * ux, cy + Math.sin(a) * r, cz + Math.cos(a) * r * uz];
    const K = 11 + ((rng() * 3) | 0), R = sp.r, rings = 8;
    const ang = [], len = [];
    for (let k = 0; k < K; k++){ ang.push((k + (rng() - 0.5) * 0.35) / K * Math.PI * 2); len.push(R * (0.82 + rng() * 0.18)); }
    const push = (a, b) => { lines.push(...a, ...b); };
    const bead = (q, s) => { beads.push(...q); size.push(s); ph.push(rng() * 6.283); };
    for (let k = 0; k < K; k++){
      push(P(ang[k], 0.04 * R), P(ang[k], len[k]));
      if (rng() < 0.35) bead(P(ang[k], len[k] * (0.3 + rng() * 0.6)), 0.6 + rng() * 0.5);
    }
    for (const k of [1, (K / 3 | 0) + 1, (2 * K / 3 | 0) + 1]) push(P(ang[k % K], len[k % K]), P(ang[k % K], len[k % K] * 1.45));
    for (let j = 0; j < rings; j++){
      const f = 0.22 + 0.78 * (j + 0.5) / rings;
      for (let k = 0; k < K; k++){
        const k2 = (k + 1) % K, a2 = k2 ? ang[k2] : ang[0] + Math.PI * 2;
        const ra = Math.min(len[k], R) * f * (0.97 + rng() * 0.06), rb = Math.min(len[k2], R) * f * (0.97 + rng() * 0.06);
        const A = P(ang[k], ra), B = P(a2, rb);
        push(A, B);
        const nb = (rng() * 3.2) | 0;
        for (let b = 0; b < nb; b++){
          const t = rng();
          bead([A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t - 0.002, A[2] + (B[2] - A[2]) * t], 0.5 + rng() * 0.9);
        }
      }
    }
  }
  return { lines: new Float32Array(lines), beads: new Float32Array(beads),
           size: new Float32Array(size), phase: new Float32Array(ph) };
}

/* ══ 自然真实 · 物候 × 天气 × 时段的生灵 / 声景门控（2026-11-24 · 视觉打磨批次 2 · A）══════════════════
   为什么集中到这里：萤火、花瓣、蜻蜓、荷叶水珠、鱼跃、声景各自在 11-loop / 12-env / 12e / 12i 里
   拿 ENV.time / ENV.season / 天气名就近现算门控，扫"季节 × 天气 × 时段"全组合（probe/env-nature-unit.mjs）
   查出的穿帮（数值为改前实测）：
     ① 萤火：只认 晴 / 薄雾 —— 夏季细雨（= 梅雨，6 中 ~7 上，正是苏州萤火盛期）与雨后初晴的夏夜一只都没有；
     ② 蜻蜓：落地判据 rain>0.4，夏细雨 rain=0.342、春细雨 0.304 ⇒ 细雨里照常游弋 / 停栖；
        且**没有昼夜门** —— 夏夜 21:30 两只停栖 + 七只游弋全在；
     ③ 荷叶水珠：门只看 wetness ⇒ 暴雨 / 细雨**正下着**时盘上就在滚珠（应是雨停后的事）；
        冬季 lilyShow=0 叶盘已收，冬细雨（wet 0.9）水珠悬在空水面上滚；
     ④ 飘落花瓣 / 秋叶：着色器是**不受光**的固定色 ⇒ 春夜花瓣按白天亮度发粉光；暴雨里照常 0.6 强度慢悠悠漂；
     ⑤ 鱼跃：冬季巡游已减速（koiSpeed 0.42），跃水间隔却与夏天一样（中位 53s）；
     ⑥ 声景：叶鼓（雨打芭蕉）只看雨量 —— 冬季 bananaShow=0（叶幕枯落）照敲，冬细雨 rain 0.437 ⇒ 0.437；
        鸟鸣门写死"非冬"，可鸟种表里山雀冬季权重 2.0（全年留鸟）是死数据；
        脚步声与天气无关：雪地、积水地都是晴天的"嗒 / 沙"。
   全部只读参数集里的连续量（starAmount / dayK / rainAmount / snowAmount / windMul / 物候通道）+ 季节 / 有效天气，
   纯函数、不读 ENV、不碰 THREE，node 单测直接 import。 */
/* 萤火的天气适宜度：雨后湿夜是萤火最盛的时候；细雨（梅雨）里照飞但少；暴雨 / 雷雨 / 阴雪 = 0。 */
export const FIREFLY_WX = { clear: 1, afterrain: 1, mist: 1, drizzle: 0.55 };
/* out（可选，2026-11-24 · 第 5 批）：11-loop（萤火）与 12i（花瓣）每帧各调一次，给复用对象就零分配。 */
export function natureGates(p, season, eff, out){
  const rain = p.rainAmount || 0, snow = p.snowAmount || 0, wind = p.windMul || 1;
  const star = p.starAmount || 0;
  const dayK = _clamp01(p.dayK ?? (1 - star));
  const nightK = _sstep(0.45, 0.85, star);                 // 夜锚点 starAmount=1 ⇒ 1（门禁"夏夜晴有萤火"不受影响）
  /* ① 萤火：夏 × 夜 × 适宜天气；雨量 0.40→0.55 之间收掉（夏细雨 0.342 留、冬细雨/暴雨不可能进来） */
  const fireflies = season === 'summer'
    ? 0.9 * (FIREFLY_WX[eff] || 0) * nightK * (1 - _sstep(0.40, 0.55, rain)) * (1 - _sstep(0.02, 0.2, snow))
    : 0;
  /* ② 飘落：花期 / 秋季给量，雨把它们打下来 —— 空中的少、落得直、摆得小（湿花瓣贴着雨线掉）。
     光照：0.16 夜底 + 0.84 × 白天度，再按日轮被遮的程度压三成（阴雨天的花瓣不该比天亮）。
     默认（夏）花量 0 ⇒ 默认画面不受影响。 */
  const rainBeat = _sstep(0.2, 0.9, rain);
  const petalWx = 1 - 0.75 * rainBeat;
  const petalFall = 1 + 2.2 * rainBeat, petalSway = 1 - 0.7 * rainBeat;
  const petalLight = (0.16 + 0.84 * dayK) * (1 - 0.30 * _clamp01(p.diskFade || 0));
  /* ③ 蜻蜓（游弋 + 停栖同口径）：雨天（rain>0.12，与叶鼓起敲同一档"雨点打得响"）/ 下雪 / 大风 / 冬 / 夜 全收。
     夜判据用白天度 0.35（日落后约 −3°；真实蜻蜓黄昏还在捕食，天黑才栖）。 */
  const dragonfly = (p.dragonflyShow || 0) > 0.03 && rain <= 0.12 && snow <= 0.05 && wind <= 2.5
                  && eff !== 'storm' && eff !== 'winterrain' && eff !== 'thunder' && dayK > 0.35;
  const o = out || {};
  o.fireflies = fireflies; o.petalWx = petalWx; o.petalFall = petalFall; o.petalSway = petalSway;
  o.petalLight = petalLight; o.dragonfly = dragonfly;
  return o;
}
/* ⑧ 风与水 / 落叶的联动（2026-11-26 · 场景打造批 · 生动性）。
   现状（改前实测）：枝叶 / 柳条 / 灯笼都吃 2b-wind 的 uWindGlobal（档位 × 天气增益 + 阵风尾巴），
   而 ① 池面法线扰动与滚动只吃雨量 —— 风档在中风与台风之间切换时柳条摆幅差五倍，池面却纹丝不变；
   ② 飘落花瓣 / 秋叶只按天气常数 windMul 往 +x 漂（不看风向、不看阵风）—— 竹柳顺风倒，叶子却一律往正东飘。
   改法（全是 uniform / 标量，零新增绘制）：
     · chop：池面风皱 = 0.30 × smoothstep(0.22, 0.85, uWindGlobal)。晴 / 薄雾天增益 0.08，档位满 + 阵风尾巴
       峰值 ≈0.20 < 0.22 ⇒ 恒 0（默认画面逐位不变）；阴霾 / 雪只在阵风峰值微皱（≤0.01）；
       暴雨 / 雷雨（增益 ≈1）中风档 ≈0.075、台风档 0.30 —— 风越大池面越碎，与柳条同一个量。
       水面 shader 把它与雨量合进同一条高频扰动（uRain = min(1, 雨 + 风皱)），法线滚动另加 0.10×chop。
     · leafDrift：落叶顺风漂的速率 = 旧值 windMul×0.55 ×(1 + 1.2×阵风度)，方向改跟风向 uWindVec。
     · leafLoose：秋季阵风把更多叶子吹离枝头 —— 空中叶量 + 0.35×阵风度（只秋季；春花瓣不加量）。
   门控：on=false（低档 QUALITY natureFx=false）⇒ chop 0、阵风项 0，只保留"漂向跟风向"这一条订正
   （那是方向错，不是特效）。阵风度 = smoothstep(0.22, 0.85, uWindGlobal)，与 chop 同一把尺。 */
export function windNature(windGlobal, windMul, season, on = true, out){
  const g = on ? _sstep(0.22, 0.85, windGlobal || 0) : 0;
  const o = out || {};
  o.chop = 0.30 * g;
  o.leafDrift = (windMul || 1) * 0.55 * (1 + 1.2 * g);
  o.leafLoose = season === 'autumn' ? 0.35 * g : 0;
  return o;
}
/* ④ 荷叶水珠强度（12e tickLotusDrops）：有水（wet 0.25 起显、0.70 满）× 雨已停 × 叶盘在（lilyShow）× 未结冰。
   wet 传**有效湿度**（含雨后余韵，见 lingerStep）—— 雨停后水珠随地面一起慢慢干掉。 */
export function lotusDropK(p, wet){
  return _clamp01((wet - 0.25) / 0.45) * (1 - _sstep(0.05, 0.2, p.rainAmount || 0))
       * _sstep(0.05, 0.3, p.lilyShow ?? 1) * (1 - _sstep(0.02, 0.2, p.snowAmount || 0));
}
/* ⑤ 鱼跃频率倍率：跟巡游速度走（koiSpeed 夏 1.0 → 冬 0.42 ⇒ 1.0 → 0.25）。冷水鱼不跃；间隔 ÷ 本值。 */
export function koiBreachRate(p){
  return 0.25 + 0.75 * _clamp01(((p.koiSpeed ?? 1) - 0.42) / 0.58);
}
/* ⑤b 锦鲤游姿（2026-12-02 · 用户："游动路径与潜浮姿势感觉不对，涟漪是不是太频繁"）。
   旧实现的三处失真（11-loop 鱼段）：
     · 姿态：`rotation.z = sin(t*4)*0.1` —— 模型前向是 +x，绕 z 转是**俯仰**，鱼一直以 0.64Hz 点头 ±5.7°（像跷跷板）；
       上浮破水时整条鱼**水平平移**上去（像电梯），没有抬头 / 低头；没有摆尾。
     · 深度：所有鱼中心恒在水面下 12cm、背鳍离水面只有 2cm，永远贴着水皮，看不出"潜"。
     · 节奏：轨道角速度恒定，7 条轨道全部同向逆时针 —— 匀速转盘感。
   这里只放纯函数（node 单测直接断言），11-loop 按帧调用。数值依据：锦鲤巡游 0.2~0.5 m/s、
   "摆几下尾 → 滑行一段"交替；摆尾频率随速度 1~3Hz；上浮 / 下潜时头先抬 / 先低，俯仰通常 <20°。 */
export const KOI_SWIM = Object.freeze({
  depthMin: 0.20, depthMax: 0.30,   // 巡游中心深度基值（水面下，米），每条鱼取其一（再深平视时水面反光会把鱼吃掉）
  depthWave: 0.07,                  // 慢潜浮的总振幅（两段正弦合计上界）
  breachDepth: 0.07,                // 冒头时中心深度：背鳍高出水面 ≈ halfH − 0.07 ≈ 2.7cm
  breachDur: 4.6,                   // 一次冒头全程（秒）：上浮 40% · 停留 15% · 下潜 45%
  pitchMax: 0.34,                   // 俯仰上限（≈19°）
  rollMax: 0.12,                    // 转弯侧倾上限（≈7°）
  beatHzMin: 1.1, beatHzMax: 2.6,   // 摆尾频率：滑行 → 发力
  beatAmpGlide: 0.025, beatAmpKick: 0.11,
});
/** 巡游速度倍率：两段慢正弦叠加，均值 1（不改平均周期），范围约 0.68~1.32 ⇒ "发力—滑行"交替。 */
export function koiSpeedMul(t, phase){
  return 1 + 0.22 * Math.sin(0.23 * t + phase) + 0.10 * Math.sin(0.61 * t + 2.3 * phase);
}
/** 每条鱼的巡游深度基值（由预抽的 phase / jitter 决定，**不抽任何随机流**）。 */
export function koiDepthBase(phase, jitter){
  const u = (Math.abs(Math.sin(phase * 3.7 + jitter * 11.3)) * 0.5 + jitter * 0.5) % 1;
  return KOI_SWIM.depthMin + (KOI_SWIM.depthMax - KOI_SWIM.depthMin) * u;
}
/** 巡游深度（水面下，米）：慢潜浮，周期约 2.3 分钟 + 48 秒两段；恒在 [depthMin−wave, depthMax+wave] = [0.13, 0.37] 内。 */
export function koiCruiseDepth(t, phase, base){
  return base + 0.05 * Math.sin(0.045 * t + 1.7 * phase) + 0.02 * Math.sin(0.13 * t + phase);
}
/** 冒头权重 0→1→0：e 为冒头开始后的秒数。上浮段与下潜段用 smoothstep，速度两头为 0（无突变）。 */
export function koiBreachWeight(e, dur = KOI_SWIM.breachDur){
  if (!(e > 0) || e >= dur) return 0;
  const u = e / dur, ss = (x) => x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x);
  if (u < 0.40) return ss(u / 0.40);
  if (u < 0.55) return 1;
  return 1 - ss((u - 0.55) / 0.45);
}
/** 俯仰目标：沿实际运动方向抬头 / 低头（vy 上为正），限幅；水平速度过小时按 4cm/s 计，防悬停时竖起来。 */
export function koiPitchTarget(vy, vh){
  const a = Math.atan2(vy, Math.max(vh, 0.04));
  return Math.max(-KOI_SWIM.pitchMax, Math.min(KOI_SWIM.pitchMax, a));
}
/** 摆尾：速度倍率越高越快、越大；滑行段几乎不摆。返回 { hz, amp }（amp 为弧度）。 */
export function koiBeat(speedMul){
  const s = _clamp01((speedMul - 0.68) / 0.64);
  return { hz: KOI_SWIM.beatHzMin + (KOI_SWIM.beatHzMax - KOI_SWIM.beatHzMin) * s,
           amp: KOI_SWIM.beatAmpGlide + (KOI_SWIM.beatAmpKick - KOI_SWIM.beatAmpGlide) * s };
}
/** 轨道方向：1、3、5 号轨道顺时针，其余逆时针 —— 同轨道的鱼同向（不迎头相撞），相邻同心轨道对向而行。 */
export function koiOrbitDir(orbit){ return (orbit % 2 === 1) ? -1 : 1; }
/* ⑥ 声景各层目标（原 11-loop Snd.plan 的判据逐字搬来，wind01 由调用方从风场 uniform 算好传入）。
   改动只有三处（见上表头 ⑥），其余与旧 plan 同值：
     · drum × smoothstep(0.05, 0.35, bananaShow) —— 没有芭蕉叶就没有"雨打芭蕉"；
     · bird 冬季给 0.5（只剩山雀，频度减半；tick 把间隔 ÷ bird），其余季节 1 不变；
     · rain 与 quiet 判据不变（雨天无鸟、无虫；冬夜无虫）。 */
export function soundPlan(p, { time, season, wind01 = 0 }){
  const rain = p.rainAmount || 0;
  const windMul = p.windMul || 1;
  const wind = Math.min(1, Math.max(0, (windMul - 1) * 0.30) + wind01);
  /* "安静" = 没下雨、没大风。鸣虫在雨里和大风里都不叫 —— 这是真的生物学，
     也是听感上的必需：暴雨里再叠虫鸣，整段音景会糊成一片噪声。 */
  const quiet = rain < 0.15 && windMul < 2.2;
  const night = time === 'night';
  const dayLight = time === 'morning' || time === 'noon' || time === 'dusk';
  return {
    wind:    0.015 + wind * 0.085,
    rain:    rain * 0.14,
    /* 水声（批次 #12）：底 0.004（平静池面近耳的微响）+ 风推水（wind 0~1 ⇒ +0.014）。
       ⚠️ 与雨分层不冲突：暴雨里 lap 只占雨声的 1/10，被自然掩蔽——物理也对，
       暴雨的水声本来就是雨声本身的一部分。 */
    lap:     0.004 + wind * 0.014,
    /* 叶鼓（2026-11-22 · 美术批次 #13 雨打芭蕉·音频侧）：大叶击鼓的低频扑通。
       rain ≤ 0.12 不起（毛毛雨打不响叶子）；起后强度跟雨量（视觉侧芭蕉叶的
       uRain 抖动同吃 rainAmount ⇒ 视音频天然联动）。plan 只给门径不断言音色。
       × bananaShow（批次 2）：冬季叶幕枯落（bananaShow 0）就没有可打的叶。 */
    drum:    rain > 0.12 ? rain * _sstep(0.05, 0.35, p.bananaShow ?? 1) : 0,
    cricket: (night && quiet && season !== 'winter') ? 0.016 : 0,
    cicada:  (season === 'summer' && dayLight && !night && quiet) ? 0.020 : 0,
    frog:    (season === 'summer' && (night || time === 'dusk') && quiet) ? 0.030 : 0,
    bird:    (time === 'morning' && quiet) ? (season === 'winter' ? 0.5 : 1) : 0,
    /* 廊下风铃（2026-11-23 · 批次 #21）：与鸣虫反着来 —— 它**要风**（windMul>1.6 才起，
       即"阵风/大风"档；微风里铃不响才是对的）。季节不忌（廊下铜铃年年挂着），但冬季
       实际上响不了 —— 不是门限的锅：WEATHER_RULES 禁了冬季暴雨（老黄 2026-10-06 拍板），
       冬季最大风只有雪天 1.35。plan 只给门径，节奏由 tick 的 chimeNext 拍板。 */
    chime:   windMul > 1.6 ? Math.min(1, (windMul - 1.6) / 1.5) : 0,
    quiet:   quiet ? 1 : 0,
  };
}
/* ⑦ 脚步声音色：干地与旧版逐字相同（石 2.4kHz/Q1.8/×1.0/0.055/50ms；草 700Hz/Q0.7/×0.72/0.042/85ms）。
   雪（地面有效积雪 >0.15 起渐变、0.6 满）：频带压到 520/380Hz、Q 放宽、慢放、音量 ×0.7、尾巴拉长 = "闷"；
   积水（有效湿度 0.30 起、0.80 满，雪地不叠）：叠一记 3.2kHz 高通短噪 = "啪嗒"，强度 splash。 */
export function footstepVoice(onStone, wet = 0, snow = 0){
  const v = onStone
    ? { freq: 2400, Q: 1.8, rate: 1.0, gain: 0.055, dur: 0.05 }
    : { freq: 700,  Q: 0.7, rate: 0.72, gain: 0.042, dur: 0.085 };
  const s = _sstep(0.15, 0.6, snow);
  if (s > 0){
    const lerp = (a, b) => a + (b - a) * s;
    v.freq = lerp(v.freq, onStone ? 520 : 380); v.Q = lerp(v.Q, 0.55); v.rate = lerp(v.rate, 0.58);
    v.gain = lerp(v.gain, v.gain * 0.7); v.dur = lerp(v.dur, 0.12);
  }
  v.splash = _sstep(0.30, 0.80, wet) * (1 - s);
  return v;
}

/* ══ 空气含水量：远山 / 雾 / 地平线 / 水面反射 / 饱和 共用一个量（2026-11-24 · 批次 2 · B）══════════════════
   量证（outputs/_diag/humidity-survey-2026-11-24.mjs，改前）：五处各算各的 ——
     · 雾密度：时段 fogDensity × 季节 fogMul × 天气 fogMul（× 薄雾 mistMul）；晨 0.0088 / 午 0.0052；
     · 地平线发白：天气 skyGray（晴 0 / 雨后 0.06 / 薄雾 0.22 / 暴雨 0.80）；
     · 饱和：时段 grade × 季节 × 天气 satMul；
     · 远山谷雾 uHaze：四层**常数** 0.26/0.40/0.60/0.62 —— 雪霁（雾 ×0.72）与薄雾（雾 ×1.8×晨 1.45）一样浓；
     · 水面反射：**不受任何湿度影响** —— 薄雾 / 暴雨里倒影与晴天一样锐；
     · 雨停后：上面全部 3 秒内跳回晴天值（余韵只有材质湿度，见 lingerStep）。
   收口：H = 1 − (1−天气 humidW)(1−晨 dawnHumid)(1 − 0.55×余韵湿度增量)。
     · 雾 / 地平线 / 饱和：预设已按天气与时段标定过（老黄逐轮拍板的观感），只吃**预设之外**的增量 dH = H − Hp
       （= 雨后余韵）—— 不重复乘；
     · 远山谷雾 / 水面反射：原来不吃任何湿度，吃全量（相对晴 0.30）。
   默认（夏 · 晴 · 午）：humidW 0.30、dawnHumid 0、余韵 0 ⇒ H = Hp = 0.30 ⇒ 五个系数恰为 1 / 0（偏差 0，单测断言 <1%）。 */
export const HUMID_DEFAULT = 0.30;
export function airHumidity(p, wetExcess = 0){
  const hw = _clamp01(p.humidW ?? HUMID_DEFAULT), ht = _clamp01(p.dawnHumid || 0);
  const Hp = 1 - (1 - hw) * (1 - ht);
  const H = 1 - (1 - Hp) * (1 - 0.55 * _clamp01(wetExcess));
  return { H, Hp };
}
export function aerialFromHumidity(h, dayK = 1){
  const dH = Math.max(0, h.H - h.Hp), full = h.H - HUMID_DEFAULT;
  /* 远山 / 倒影两项乘白天度：夜里不动 —— mist-guard 的夜+薄雾"山 ≤ 天 + 2.5"只剩 ~0.5 余量
     （见该门 2026-11-06 重定标注释），夜里远山本就只剩雾填充的剪影，加谷雾没有可读的收益。 */
  const dk = _clamp01(dayK);
  return {
    fogK: 1 + 0.65 * dH,                                     // 雨刚停：雾 +25%（余韵满档 dH≈0.39）
    horizonMix: 0.30 * dH * dk,                  // 地平线往雾色发白；夜里不动（mist-guard 的"山≤天"）
    satK: 1 - 0.10 * dH,                                     // 水汽压一点饱和（−4%）
    /* 远山谷雾（午）：雪霁 0.78 / 晴 1 / 雨后 1.06 / 晴晨 ≈1.36 / 暴雨 1.56 / 薄雾 1.64（四层 uHaze 封顶 0.92，峰顶照旧 100% 山色） */
    hillHazeK: Math.max(0.6, Math.min(2.0, 1 + 1.6 * full * dk)),
    /* 水面反射往地平线色蒙一层：H ≤ 0.45 不动（晴 / 雨后 / 雪 / 雪霁倒影照旧锐），薄雾 / 暴雨 ≈0.25 */
    reflHaze: Math.max(0, Math.min(0.32, 0.5 * (h.H - 0.45) / 0.55)) * dk,
  };
}

/* ══ 天气余韵：雨停慢慢干、雪停先化屋顶石面再化地面（2026-11-24 · 批次 2 · C）══════════════════════════
   为什么要它：wetness / snowCover 是天气预设的直出值，切天气走 3 秒过渡 ⇒ 暴雨 → 晴，3 秒后地面全干、
   积水 / 檐滴 / 荷叶水珠一齐消失；银装素裹 → 晴，3 秒后满园雪一起化光（屋顶与地面同速）。
   现有"雨后"只有 afterrain 这个**静态预设**（wetness 0.85 恒定），没有计时器（已搜：12e postRainK / tickLotusDrops
   都直读 wetness，12-env / 11-loop 无相关计时）。
   做法：不改预设、不动 ENV.cur（mixInto / 流转每帧都会重写它），另存三条**慢降快升**的水位
     L = max(预设直出值, L − 速率 × 进度)：
       · 升（开始下雨 / 下雪）立即跟随 —— 余韵只管"停之后"；
       · 降按"游戏秒 + 流转小时"两路累计：静看 5 分钟干透 / 屋顶石面 3 分钟化完 / 地面 8 分钟；
         时光流转（0.4 时/秒）按游戏内小时算：2 / 1.5 / 4 小时 —— 流转快进时余韵也跟着快进；
   applyState 换季 / 偶得 / 四季演示、settleEnv（明信片）⇒ reset：时间跳了几个月，不该带着上一幕的雪。 */
export const LINGER = { wetSec: 300, snowFastSec: 180, snowGroundSec: 480, wetHr: 2.0, snowFastHr: 1.5, snowGroundHr: 4.0,
                        meltWet: 0.55 };
export function lingerInit(p){
  const L = { wet: 0, snowF: 0, snowG: 0 };
  return lingerReset(L, p);
}
export function lingerReset(L, p){
  L.wet = p.wetness || 0; L.snowF = p.snowCover || 0; L.snowG = p.snowCover || 0;
  return L;
}
/* decayOnly：只许降不许升 —— applyState 拨时辰时朝**新目标**推进"跳过的小时"用：
   新目标若更湿（开始下雨），升要等 3 秒过渡把 cur 带上来，不能在过渡开始前一帧就把地面打湿。 */
const _slew = (cur, target, drop, decayOnly) =>
  target >= cur ? (decayOnly ? cur : target) : Math.max(target, cur - drop);
export function lingerStep(L, p, dt, dHours = 0, decayOnly = false){
  const dts = Math.max(0, dt), dh = Math.abs(dHours);
  L.wet   = _slew(L.wet,   p.wetness   || 0, dts / LINGER.wetSec        + dh / LINGER.wetHr,        decayOnly);
  L.snowF = _slew(L.snowF, p.snowCover || 0, dts / LINGER.snowFastSec   + dh / LINGER.snowFastHr,   decayOnly);
  L.snowG = _slew(L.snowG, p.snowCover || 0, dts / LINGER.snowGroundSec + dh / LINGER.snowGroundHr, decayOnly);
  /* 屋顶石面化得快：任何时刻不比地面多（升时两者同值，降时 F 先走） */
  if (L.snowF > L.snowG) L.snowF = L.snowG;
  /* 雪化湿地（2026-11-26 · 场景打造批；HANDOFF-11-24 已知未做"雪化时地面不变湿"）：
     地面积雪在化（余韵水位 snowG 高于预设）⇒ 雪水把地面打湿，复用雨余韵的湿度通道 L.wet ——
     湿光 / 积水 / 檐滴 / 空气含水量（wetExcess）全走现成写口，不新增 uniform。
     湿度 = meltWet × smoothstep(0, 0.15, 待化量)：化雪全程约 0.55（积水约半档，檐下化雪滴水），
     待化量 <0.15 时随之收；化完后 L.wet 按雨余韵同一速率（5 分钟 1.0→0）约 3 分钟干透。
     只抬不压（max）：雨夹雪后的更湿状态不被它拉低。decayOnly（拨时辰跳过的小时）不抬 —— 与"只许降"同义。
     雪 → 雪霁：预设积雪仍满 ⇒ 待化量 0 ⇒ 不湿（雪霁的景是积雪还在）。 */
  if (!decayOnly){
    const melt = L.snowG - (p.snowCover || 0);
    if (melt > 0){ const mw = LINGER.meltWet * _sstep(0, 0.15, melt); if (mw > L.wet) L.wet = mw; }
  }
  return L;
}
/* ══ 地表三项的"变了才算"门（2026-11-24 · 第 5 批 · 慢更新分流）════════════════════════════════
   12-env 的 tickLinger 每帧都调 applySurfaces：现算 lingerEff / airHumidity / aerialFromHumidity（4 个新对象）、
   写雪 / 湿 / 雾 / 地平线 / 饱和 / 四层远山谷雾 / 水面反射。可这些输入在稳态里几乎不动：
   余韵最快的屋顶雪化速率 1/180 每秒 ≈ 每帧 9e-5；预设值只在过渡 / 流转 / applyState 时变（那时 applyEnv 自己会全量写）。
   判据（dirty 返回 true 才重算并记下这次的输入）：
     · 余韵生效值 max(预设, 水位) 三项：变化超过 SURFACE_EPS = 1e-3 才算 —— 1e-3 的积雪 / 湿度台阶肉眼不可见
       （applyWetness 自己就有 0.004 的死区；雪覆盖 1e-3 ≈ 一张 2048 雪罩上 2 个像素级的阈值移动）。
       末梢：生效值落回预设值（化完 / 干透）但与上次写入不同 ⇒ 立刻补写，保证终值精确、不残留 <1e-3 的尾巴。
       最大"台阶" = 1e-3，间隔约 0.18s（屋顶雪化）～0.3s（地面变干），见上 —— 不需要插值。
     · 其余直读的预设通道（湿 / 雪直出、两项湿度、白天度 / 星量、雾密度、饱和、地平线色 / 雾色）：任何变化即重算（零阈值）。
     · extra：调用方给的"写口就绪数"（远山 uHaze uniform 编译出来了几个、水面 uReflHaze 在不在）——
       延迟编译出来的 uniform 第一帧就补写，不靠下一次输入变化。
   时光流转 / 拖滑杆 / setEnv 都会让 applyEnv 跑，applyEnv 末尾的 applySurfaces 不经此门，并调 sync 记下输入（立即刷新）。 */
export const SURFACE_EPS = 1e-3;
const _SG_N = 17;
export class SurfaceGate {
  constructor(){ this.k = new Float64Array(_SG_N).fill(NaN); this.v = new Float64Array(_SG_N); this.skips = 0; this.runs = 0; }
  _read(L, p, extra){
    const v = this.v, w0 = p.wetness || 0, s0 = p.snowCover || 0;
    v[0] = Math.max(w0, L ? L.wet : 0); v[1] = Math.max(s0, L ? L.snowG : 0); v[2] = Math.max(s0, L ? L.snowF : 0);
    v[3] = w0; v[4] = s0; v[5] = p.humidW ?? NaN; v[6] = p.dawnHumid || 0; v[7] = p.dayK ?? NaN; v[8] = p.starAmount || 0;
    v[9] = p.fogDensity; v[10] = p.grade ? p.grade.saturation : NaN;
    const h = p.skyHorizon, f = p.fogColor;
    v[11] = h ? h.r : NaN; v[12] = h ? h.g : NaN; v[13] = h ? h.b : NaN;
    v[14] = f ? f.r : NaN; v[15] = f ? f.g : NaN; v[16] = extra || 0;
    /* fogColor.b 并进 16 号位会丢精度 ⇒ 单独比（见 dirty） */
    this._fb = f ? f.b : NaN;
    return v;
  }
  /** true = 需要重算（同时把当前输入记为"已写入"）；false = 与上次写入相同或只差亚阈值的余韵 */
  dirty(L, p, extra = 0){
    const v = this._read(L, p, extra), k = this.k;
    let d = !(this._fb === this._kfb);
    for (let i = 0; i < 3 && !d; i++){
      const dv = Math.abs(v[i] - k[i]);
      if (!(dv <= SURFACE_EPS)) d = true;                         // 超阈值（含首帧 NaN）
      else if (dv > 0 && v[i] === v[i < 1 ? 3 : 4]) d = true;     // 末梢：落回预设值，补写精确终值
    }
    for (let i = 3; i < _SG_N && !d; i++) if (!(v[i] === k[i] || (v[i] !== v[i] && k[i] !== k[i]))) d = true;
    if (d){ k.set(v); this._kfb = this._fb; this.runs++; } else this.skips++;
    return d;
  }
  /** 外部已全量写过（applyEnv）：记下这次输入，下一帧起按它判 */
  sync(L, p, extra = 0){ this.k.set(this._read(L, p, extra)); this._kfb = this._fb; }
}

/* 实际落到画面的三项：wet（材质湿光 / 积水 / 檐滴 / 水珠 / 脚步）、snowGround（地面 / 植被）、snowFast（屋顶 / 石面），
   以及余韵比预设多出的湿度 wetExcess（喂 airHumidity）。 */
export function lingerEff(L, p){
  const w0 = p.wetness || 0, s0 = p.snowCover || 0;
  const wet = Math.max(w0, L ? L.wet : 0);
  return { wet, snowGround: Math.max(s0, L ? L.snowG : 0), snowFast: Math.max(s0, L ? L.snowF : 0),
           wetExcess: wet - w0 };
}
