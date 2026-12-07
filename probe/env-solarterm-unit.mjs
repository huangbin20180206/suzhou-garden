// @guards: src/12j-solarterm.js, src/12g-phenology.js
// 节气单测（12j-solarterm）：node:test，零依赖。锁住"太阳视黄经算出的交节日 = 公认交节日（北京时间）"、
// 候的三等分切分、节气 → 季节（四立为界）、七十二候表完整，以及节令下的两处物候细项（蜡梅 / 牡丹）。
// 公认日期口径：紫金山天文台《二〇二六年日历资料》（各历书 / 香港天文台同），2026-12-07 联网核对。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  SOLAR_TERMS, PENTADS, termStart, solarTermOf, solarTermLabel, seasonOfTermIndex,
  termSeasonOfDoy, doyOfDate, parseRealSeasonParam, fmtDate,
} from '../src/12j-solarterm.js';
import { doyOf } from '../src/12h-solar.js';
import { phenoChannels } from '../src/12g-phenology.js';

/* 北京某日正午 */
const bj = (s) => { const [y, m, d] = s.split('-').map(Number); return new Date(Date.UTC(y, m - 1, d, 4)); };

/* 2026 年 24 个交节日（北京时间）。⚠️ 雨水 23:52、春分 22:46、惊蛰 21:59 离午夜很近 —— 算法误差若 > 2 小时就会错一天，这几条最有牙。 */
const ACCEPTED_2026 = {
  小寒: '2026-01-05', 大寒: '2026-01-20', 立春: '2026-02-04', 雨水: '2026-02-18', 惊蛰: '2026-03-05', 春分: '2026-03-20',
  清明: '2026-04-05', 谷雨: '2026-04-20', 立夏: '2026-05-05', 小满: '2026-05-21', 芒种: '2026-06-05', 夏至: '2026-06-21',
  小暑: '2026-07-07', 大暑: '2026-07-23', 立秋: '2026-08-07', 处暑: '2026-08-23', 白露: '2026-09-07', 秋分: '2026-09-23',
  寒露: '2026-10-08', 霜降: '2026-10-23', 立冬: '2026-11-07', 小雪: '2026-11-22', 大雪: '2026-12-07', 冬至: '2026-12-22',
};

test('2026 年 24 个交节日与公认日期逐日一致（太阳视黄经 Meeus 低精度式）', () => {
  for (const t of SOLAR_TERMS){
    const s = termStart(2026, t.index);
    assert.equal(fmtDate(s.date), ACCEPTED_2026[t.name], `${t.name}`);
  }
});

test('点名的四个交节日：立春 2/4、夏至 6/21、大雪 12/7、冬至 12/22 —— 当天即新节气，前一天仍是旧节气', () => {
  const cases = [['2026-02-04', '立春', '2026-02-03', '大寒'], ['2026-06-21', '夏至', '2026-06-20', '芒种'],
                 ['2026-12-07', '大雪', '2026-12-06', '小雪'], ['2026-12-22', '冬至', '2026-12-21', '大雪']];
  for (const [d, name, prev, prevName] of cases){
    const st = solarTermOf(bj(d));
    assert.equal(st.name, name, d);
    assert.equal(fmtDate(st.start), d);
    assert.equal(st.hou, 0, `${d} 交节当天是一候`);
    assert.equal(solarTermOf(bj(prev)).name, prevName, prev);
  }
});

test('交节当天的早晚都算新节气（大雪 10:52 交节：当天 00:30 也已是大雪）', () => {
  const early = new Date(Date.UTC(2026, 11, 6, 16, 30));   // 北京 12/7 00:30
  assert.equal(solarTermOf(early).name, '大雪');
  const late = new Date(Date.UTC(2026, 11, 6, 15, 30));    // 北京 12/6 23:30
  assert.equal(solarTermOf(late).name, '小雪');
});

test('候的切分：大雪 12/7 一候鹖鴠不鸣 → 12/12 二候虎始交 → 12/17 三候荔挺出，各 5 天', () => {
  const want = [['2026-12-07', 0, '鹖鴠不鸣'], ['2026-12-11', 0, '鹖鴠不鸣'], ['2026-12-12', 1, '虎始交'],
                ['2026-12-16', 1, '虎始交'], ['2026-12-17', 2, '荔挺出'], ['2026-12-21', 2, '荔挺出']];
  for (const [d, hou, text] of want){
    const st = solarTermOf(bj(d));
    assert.equal(st.name, '大雪', d);
    assert.equal(st.hou, hou, d);
    assert.equal(st.houText, text, d);
  }
  assert.equal(solarTermLabel(solarTermOf(bj('2026-12-07'))), '大雪 · 一候 鹖鴠不鸣');
});

test('一整年逐日扫：每个节气 14~16 天、每候 4~6 天，三候次序 0→1→2 不倒退', () => {
  let prev = null, termLen = 0, houLen = 0;
  for (let i = 0; i < 400; i++){
    const st = solarTermOf(new Date(Date.UTC(2026, 0, 1, 4) + i * 86400000));
    if (prev && st.index !== prev.index){
      if (i > 20 && termLen) assert.ok(termLen >= 14 && termLen <= 16, `${prev.name} ${termLen} 天`);
      assert.equal(st.index, (prev.index + 1) % 24);
      assert.equal(st.hou, 0);
      termLen = 0; houLen = 0;
    } else if (prev && st.hou !== prev.hou){
      assert.equal(st.hou, prev.hou + 1);
      if (houLen) assert.ok(houLen >= 4 && houLen <= 6, `${prev.name}${prev.houLabel} ${houLen} 天`);
      houLen = 0;
    }
    termLen++; houLen++; prev = st;
  }
});

test('七十二候表：24 × 3 条、无空串；几处通行写法逐字核对', () => {
  assert.equal(PENTADS.length, 24);
  for (const p of PENTADS){ assert.equal(p.length, 3); for (const s of p) assert.ok(s && s.length >= 2); }
  const at = (name) => PENTADS[SOLAR_TERMS.find(t => t.name === name).index];
  assert.deepEqual(at('立春'), ['东风解冻', '蛰虫始振', '鱼陟负冰']);
  assert.deepEqual(at('大雪'), ['鹖鴠不鸣', '虎始交', '荔挺出']);
  assert.deepEqual(at('冬至'), ['蚯蚓结', '麋角解', '水泉动']);
  assert.deepEqual(at('清明'), ['桐始华', '田鼠化为鴽', '虹始见']);
  assert.deepEqual(at('大暑'), ['腐草为萤', '土润溽暑', '大雨时行']);
  assert.deepEqual(at('小雪'), ['虹藏不见', '天气上升地气下降', '闭塞而成冬']);
});

test('节气 → 季节：四立为界（立夏当天已是夏、立冬前一天仍是秋）', () => {
  assert.equal(seasonOfTermIndex(0), 'spring');
  assert.equal(seasonOfTermIndex(5), 'spring');
  assert.equal(seasonOfTermIndex(6), 'summer');
  assert.equal(seasonOfTermIndex(12), 'autumn');
  assert.equal(seasonOfTermIndex(18), 'winter');
  assert.equal(seasonOfTermIndex(23), 'winter');
  assert.equal(solarTermOf(bj('2026-05-05')).season, 'summer');
  assert.equal(solarTermOf(bj('2026-05-04')).season, 'spring');
  assert.equal(solarTermOf(bj('2026-11-06')).season, 'autumn');
  assert.equal(solarTermOf(bj('2026-11-07')).season, 'winter');
  assert.equal(solarTermOf(bj('2026-02-03')).season, 'winter');
  assert.equal(solarTermOf(bj('2026-02-04')).season, 'spring');
  // doy 版本（12-env 归一化用，按 SITE.year = 2027 的日历）
  assert.equal(termSeasonOfDoy(doyOf(5, 20)), 'summer');
  assert.equal(termSeasonOfDoy(doyOf(11, 20)), 'winter');
  assert.equal(termSeasonOfDoy(doyOf(8, 20)), 'autumn');
  assert.equal(termSeasonOfDoy(doyOf(2, 20)), 'spring');
});

test('北京日期 → doy：闰年 2/29 并进 2/28；12/7 = 341', () => {
  assert.equal(doyOfDate({ month: 12, day: 7 }), 341);
  assert.equal(doyOfDate({ month: 2, day: 29 }), doyOf(2, 28));
  assert.equal(solarTermOf(bj('2026-12-07')).doy, 341);
});

test('URL 解析：?season=real 开、?season=off 关、未给 = null；?jieqiDate 钉日期、坏日期丢弃', () => {
  assert.equal(parseRealSeasonParam('?season=real').on, true);
  assert.equal(parseRealSeasonParam('?season=off').on, false);
  assert.equal(parseRealSeasonParam('?q=1').on, null);
  assert.equal(parseRealSeasonParam('').on, null);
  const p = parseRealSeasonParam('?season=real&jieqiDate=2026-12-22');
  assert.equal(solarTermOf(p.date).name, '冬至');
  assert.equal(parseRealSeasonParam('?jieqiDate=2026-02-30').date, null);
  assert.equal(parseRealSeasonParam('?jieqiDate=abc').date, null);
});

/* ── 节令下的物候细项（12g 花历本来就按 doy 连续取值；「跟随真实节令」把真实日期的 doy 送进去即生效）── */
test('物候细项：小寒 / 大寒里蜡梅盛开（园中腊梅与花圃蜡梅）', () => {
  for (const d of ['2026-01-05', '2026-01-20', '2026-01-28']){
    const p = phenoChannels(solarTermOf(bj(d)).doy);
    assert.ok(p.plumYellowShow > 0.95, `${d} plumYellowShow=${p.plumYellowShow}`);
    assert.ok(p.gardenWintersweet > 0.95, `${d} gardenWintersweet=${p.gardenWintersweet}`);
  }
});

test('物候细项：清明交节日牡丹未开、谷雨交节日牡丹已盛（"谷雨三朝看牡丹"）', () => {
  const qm = phenoChannels(solarTermOf(bj('2026-04-05')).doy).gardenPeony;
  const gy = phenoChannels(solarTermOf(bj('2026-04-20')).doy).gardenPeony;
  assert.ok(qm < 0.03, `清明 gardenPeony=${qm}`);
  assert.ok(gy > 0.95, `谷雨 gardenPeony=${gy}`);
});
