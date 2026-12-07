// 12j-solarterm: 二十四节气与七十二候 —— 纯函数模块（2026-12-07）。
/* 为什么单独一个文件、而且只 import 零依赖的 12h-solar：
   ① node 下直接单测（probe/env-solarterm-unit.mjs 锁 2026 年交节日与候的切分），不碰 THREE / DOM；
   ② 12-env（「跟随真实节令」开关 + 开场 HUD 小字）要读它，放进 12-env 会让单测拖进整个场景。
   口径：
     · 交节 = 太阳**视黄经**每到 15° 的整数倍（春分 0°、立春 315°…），Meeus《天文算法》第 25 章低精度式
       （几何平黄经 + 中心差 + 章动与光行差的简化修正），精度约 0.01° ≈ 15 分钟；ΔT（≈70 秒）忽略。
     · 按**东八区（北京时间）**日期定"交节日"：交节时刻落在哪一天，那一天就是该节气的第一天（与通行历书同）。
     · 候：每个节气 15° 均分三候（各 5°，≈5 天），同样按"交候时刻落在哪天"取日。
     · 七十二候文字取清代《月令七十二候集解》通行本（与《逸周书·时训解》大同，个别字取集解：
       雨水二候「鸿雁来」、惊蛰二候「仓庚鸣」、清明二候「田鼠化为鴽」）。 */
import { doyOf, dateOfDoy, SITE } from './12h-solar.js';

const D2R = Math.PI / 180;
const DAY_MS = 86400000;
const TZ_MS = 8 * 3600000;                         // 东八区
const JD_UNIX0 = 2440587.5;                        // 1970-01-01T00:00Z 的儒略日
const YEAR_DAYS = 365.2422;

/* ── 二十四节气（从立春起排，index 0..23）：名称 + 视黄经 ── */
export const SOLAR_TERMS = [
  ['立春', 315], ['雨水', 330], ['惊蛰', 345], ['春分', 0],   ['清明', 15],  ['谷雨', 30],
  ['立夏', 45],  ['小满', 60],  ['芒种', 75],  ['夏至', 90],  ['小暑', 105], ['大暑', 120],
  ['立秋', 135], ['处暑', 150], ['白露', 165], ['秋分', 180], ['寒露', 195], ['霜降', 210],
  ['立冬', 225], ['小雪', 240], ['大雪', 255], ['冬至', 270], ['小寒', 285], ['大寒', 300],
].map(([name, lon], index) => Object.freeze({ index, name, lon }));

/* ── 七十二候（与 SOLAR_TERMS 同序，每节三候）──《月令七十二候集解》 ── */
export const PENTADS = [
  ['东风解冻', '蛰虫始振', '鱼陟负冰'],           // 立春
  ['獭祭鱼', '鸿雁来', '草木萌动'],               // 雨水
  ['桃始华', '仓庚鸣', '鹰化为鸠'],               // 惊蛰
  ['玄鸟至', '雷乃发声', '始电'],                 // 春分
  ['桐始华', '田鼠化为鴽', '虹始见'],             // 清明
  ['萍始生', '鸣鸠拂其羽', '戴胜降于桑'],         // 谷雨
  ['蝼蝈鸣', '蚯蚓出', '王瓜生'],                 // 立夏
  ['苦菜秀', '靡草死', '麦秋至'],                 // 小满
  ['螳螂生', '鵙始鸣', '反舌无声'],               // 芒种
  ['鹿角解', '蜩始鸣', '半夏生'],                 // 夏至
  ['温风至', '蟋蟀居壁', '鹰始挚'],               // 小暑
  ['腐草为萤', '土润溽暑', '大雨时行'],           // 大暑
  ['凉风至', '白露降', '寒蝉鸣'],                 // 立秋
  ['鹰乃祭鸟', '天地始肃', '禾乃登'],             // 处暑
  ['鸿雁来', '玄鸟归', '群鸟养羞'],               // 白露
  ['雷始收声', '蛰虫坯户', '水始涸'],             // 秋分
  ['鸿雁来宾', '雀入大水为蛤', '菊有黄华'],       // 寒露
  ['豺乃祭兽', '草木黄落', '蛰虫咸俯'],           // 霜降
  ['水始冰', '地始冻', '雉入大水为蜃'],           // 立冬
  ['虹藏不见', '天气上升地气下降', '闭塞而成冬'], // 小雪
  ['鹖鴠不鸣', '虎始交', '荔挺出'],               // 大雪
  ['蚯蚓结', '麋角解', '水泉动'],                 // 冬至
  ['雁北乡', '鹊始巢', '雉始雊'],                 // 小寒
  ['鸡始乳', '征鸟厉疾', '水泽腹坚'],             // 大寒
];
export const HOU_LABEL = ['一候', '二候', '三候'];

/* 节气 → 场景季节（四立为界）：立春~立夏前 = 春，立夏~立秋前 = 夏，立秋~立冬前 = 秋，立冬~立春前 = 冬。
   ⚠️ 与 12g seasonOfDoy 的"气象季"（3~5 月春…）不同：5/5~5/31、8/7~8/31、11/7~11/30、2/4~2/28 两者不一致，
      「跟随真实节令」时以本表为准（12-env applyState 的 seasonRule:'term'）。 */
const SEASONS = ['spring', 'summer', 'autumn', 'winter'];
export const seasonOfTermIndex = (i) => SEASONS[Math.floor((((i % 24) + 24) % 24) / 6)];

const norm360 = (x) => ((x % 360) + 360) % 360;
/* 角差归到 (-180, 180] */
const dAng = (a, b) => { let d = norm360(a - b); if (d > 180) d -= 360; return d; };

export const jdOfMs = (ms) => ms / DAY_MS + JD_UNIX0;
export const msOfJd = (jd) => (jd - JD_UNIX0) * DAY_MS;

/* 太阳视黄经（度），Meeus 低精度式。jd 按 UT 传入即可（误差 ≪ 1 天）。 */
export function sunApparentLon(jd){
  const T = (jd - 2451545.0) / 36525;
  const L0 = 280.46646 + 36000.76983 * T + 0.0003032 * T * T;
  const M = (357.52911 + 35999.05029 * T - 0.0001537 * T * T) * D2R;
  const C = (1.914602 - 0.004817 * T - 0.000014 * T * T) * Math.sin(M)
          + (0.019993 - 0.000101 * T) * Math.sin(2 * M)
          + 0.000289 * Math.sin(3 * M);
  const omega = (125.04 - 1934.136 * T) * D2R;
  return norm360(L0 + C - 0.00569 - 0.00478 * Math.sin(omega));
}

/* 求太阳视黄经到达 targetLon 的时刻（JD），从 jdGuess 附近（±半年内）牛顿迭代。 */
export function jdOfSunLon(targetLon, jdGuess){
  let jd = jdGuess;
  for (let k = 0; k < 12; k++){
    const d = dAng(targetLon, sunApparentLon(jd));
    jd += d * YEAR_DAYS / 360;
    if (Math.abs(d) < 1e-6) break;
  }
  return jd;
}

/* ms（UTC 时间戳）→ 北京日期 {year, month, day}；以及反向：北京某日 0 点的 ms。 */
export function bjDateOfMs(ms){
  const d = new Date(ms + TZ_MS);
  return { year: d.getUTCFullYear(), month: d.getUTCMonth() + 1, day: d.getUTCDate() };
}
export const bjMidnightMs = (year, month, day) => Date.UTC(year, month - 1, day) - TZ_MS;
const ymd = (o) => `${o.year}-${String(o.month).padStart(2, '0')}-${String(o.day).padStart(2, '0')}`;

/* 某年某节气的交节时刻与交节日（北京）。year = 公历年（小寒 / 大寒在该年 1 月）。 */
export function termStart(year, index){
  const t = SOLAR_TERMS[((index % 24) + 24) % 24];
  // 粗估：春分 ≈ 3/20，之后每 15° ≈ 15.2 天；小寒 / 大寒 / 立春 / 雨水 / 惊蛰（黄经 ≥285°）落在当年春分之前
  const off = (t.lon >= 285 ? t.lon - 360 : t.lon) * YEAR_DAYS / 360;
  const guess = jdOfMs(Date.UTC(year, 2, 20, 12)) + off;
  const jd = jdOfSunLon(t.lon, guess);
  const ms = msOfJd(jd);
  return { index: t.index, name: t.name, lon: t.lon, jd, ms, date: bjDateOfMs(ms) };
}

/* ── 主入口：给定 Date（或 ms），按北京日期给出当下的节气与候 ──
   判法：取该北京日**结束时刻**（次日 0 点）的太阳视黄经 λ —— 当天交节 / 交候即算当天起。 */
export function solarTermOf(date = new Date()){
  const ms = date instanceof Date ? date.getTime() : Number(date);
  const today = bjDateOfMs(ms);
  const endMs = bjMidnightMs(today.year, today.month, today.day) + DAY_MS;
  const lam = sunApparentLon(jdOfMs(endMs));
  const sinceSpring = norm360(lam - 315);                // 自立春起的黄经差
  const index = Math.floor(sinceSpring / 15) % 24;
  const hou = Math.min(2, Math.floor((sinceSpring - index * 15) / 5));
  const term = SOLAR_TERMS[index];
  // 交节时刻：在当天结束时刻之前、最近一次到达 term.lon
  const back = norm360(lam - term.lon) * YEAR_DAYS / 360;
  const startJd = jdOfSunLon(term.lon, jdOfMs(endMs) - back);
  const startMs = msOfJd(startJd);
  const houJd = hou ? jdOfSunLon(norm360(term.lon + hou * 5), startJd + hou * 5) : startJd;
  const next = SOLAR_TERMS[(index + 1) % 24];
  const nextJd = jdOfSunLon(next.lon, startJd + 15.2);
  return {
    index, name: term.name, lon: term.lon, sunLon: lam,
    start: bjDateOfMs(startMs), startMs,
    hou, houLabel: HOU_LABEL[hou], houText: PENTADS[index][hou],
    houStart: bjDateOfMs(msOfJd(houJd)),
    next: { name: next.name, date: bjDateOfMs(msOfJd(nextJd)) },
    season: seasonOfTermIndex(index),
    today, doy: doyOfDate(today),
  };
}

/* HUD 一行：「大雪 · 一候 鹖鴠不鸣」 */
export const solarTermLabel = (st) => `${st.name} · ${st.houLabel} ${st.houText}`;
export const fmtDate = ymd;

/* 北京日期 → 场景 doy（12h 按 365 天的平年算：闰年 2/29 并进 2/28，3/1 起与平年同一日序）。 */
export function doyOfDate({ month, day }){
  return doyOf(month, month === 2 ? Math.min(day, 28) : day);
}

/* 场景 doy → 该日所在节气的季节（按 12h 的 SITE.year 那一年的日历）。
   12-env 在「跟随真实节令」下用它代替 12g 的气象季，使 season 与 doy 不互相打架。 */
export function termSeasonOfDoy(doy, year = SITE.year){
  const { month, day } = dateOfDoy(doy);
  return solarTermOf(Date.UTC(year, month - 1, day, 4)).season;   // 北京当天正午
}

/* ── URL / 存储解析（纯函数，便于单测）──
   ?season=real 打开；?season=<其它> 不碰；返回 true / false / null（null = URL 未指定，听 localStorage）。
   ?jieqiDate=YYYY-MM-DD 把"今天"钉到某天（主控截图 / 复现用，不写 localStorage）。 */
export function parseRealSeasonParam(search){
  let q;
  try { q = new URLSearchParams(String(search || '').split('#')[0]); } catch { return { on: null, date: null }; }
  const s = q.get('season');
  const on = s === 'real' ? true : (s === 'off' || s === 'fixed') ? false : null;
  const d = q.get('jieqiDate');
  let date = null;
  if (d && /^\d{4}-\d{2}-\d{2}$/.test(d)){
    const [y, m, dd] = d.split('-').map(Number);
    const ms = Date.UTC(y, m - 1, dd, 4);                  // 北京当天正午
    const back = bjDateOfMs(ms);
    if (back.year === y && back.month === m && back.day === dd) date = new Date(ms);
  }
  return { on, date };
}
