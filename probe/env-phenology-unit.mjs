// 花历单测（12g-phenology）：node:test，零依赖。锁住"春无荷花 / 秋无梅花 / 夏秋无紫藤花 / 秋无桃子"等常识，
// 外加花期峰值点（红梅 2/25、荷花 8/1）——曲线改坏时在 node 里就红，不必等截图门。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { doyOf } from '../src/12h-solar.js';
import { SEASON_DOY, phenoChannels, xunOfDoy } from '../src/12g-phenology.js';

const NONE = 0.03;   // 旧显隐阈值：低于它即"不出现"
const at = (season) => phenoChannels(SEASON_DOY[season]);

/* ⚠️ 2026-11-08 老黄："春天的池塘为什么什么植物都没有？"
   —— 这条断言原来把 **lilyShow（荷叶/睡莲叶盘）** 跟荷花绑在一起要求"春无"。
   那是错的常识：苏州 4 月中旬池塘里**荷叶已经铺开**，4/12 时一片都没有才是反常。
   荷**花**（lotusShow / bud / bloom / pod）春无是对的（6 月下旬才开），
   荷叶必须单独判、而且要求"有明显一片"。改判据的同时把荷叶的生长曲线
   起点从 4/1 提前到 3 月中（见 12g 的 lotusLeaf）。 */
test('春季代表日：没有荷花（荷花瓣 / 荷苞 / 莲蓬都不出），但**荷叶已经在长**', () => {
  const p = at('spring');
  for (const k of ['lotusShow', 'lotusPodShow', 'lotusBud', 'lotusBloom', 'lotusPod']) {
    assert.ok(p[k] < NONE, `${k}=${p[k]}`);
  }
  assert.ok(p.lilyShow > 0.3, `春季荷叶应当已经出水：lilyShow=${p.lilyShow}`);
});

test('秋季代表日：没有梅花（红梅 / 腊梅 / 合并通道）', () => {
  const p = at('autumn');
  for (const k of ['plumRedShow', 'plumYellowShow', 'plumBlossomShow']) assert.ok(p[k] < NONE, `${k}=${p[k]}`);
});

test('夏季、秋季代表日：没有紫藤花串（叶仍在）', () => {
  for (const s of ['summer', 'autumn']) {
    const p = at(s);
    assert.ok(p.wisteriaBloom < NONE, `${s} wisteriaBloom=${p.wisteriaBloom}`);
    assert.ok(p.wisteriaShow > 0.5, `${s} wisteriaShow=${p.wisteriaShow}`);
  }
});

test('秋季代表日：没有桃子', () => {
  assert.ok(at('autumn').peachFruitShow < NONE);
});

test('峰值点：红梅 2/25 盛开', () => {
  assert.ok(phenoChannels(doyOf(2, 25)).plumRedShow > 0.95);
});

test('峰值点：荷花 8/1 盛开且 GLB 三态只亮"花"', () => {
  const p = phenoChannels(doyOf(8, 1));
  assert.ok(p.lotusShow > 0.95);
  assert.ok(p.lotusBloom > 0.95 && p.lotusBud === 0 && p.lotusPod === 0);
});

test('旬坐标：2 月上旬起点 = 3、12 月 31 日 < 36', () => {
  assert.equal(xunOfDoy(doyOf(2, 1)), 3);
  const x = xunOfDoy(doyOf(12, 31));
  assert.ok(x > 35 && x < 36, String(x));
});

/* ══ 桂花（2026-11-23 · 批次 #19）═════════════════════════════════════════
   桂花树是本批新栽的（08-assemble 的 '桂@23.5,17'），它的花显隐完全由
   osmanthusShow 驱动（12f 的 SEASON_PRESENCE）。这条通道此前**空转**：
   曲线一直在算，园里没有树消费它（12g 原注释"园中暂无桂树：数据先行"）。
   现在树有了 ⇒ 曲线必须被锁住，否则哪天有人调曲线会把桂花调没、或让它冬天开。 */
test('桂花：秋季盛开、冬春无花（金桂 9 下旬~10 月中）', () => {
  assert.ok(phenoChannels(doyOf(10, 1)).osmanthusShow > 0.95, '10/1 应满开');
  assert.ok(phenoChannels(doyOf(12, 1)).osmanthusShow < NONE, '12/1 应谢尽');
  assert.ok(phenoChannels(doyOf(4, 1)).osmanthusShow < NONE, '4/1 应无花');
});

test('桂花与腊梅花期不重叠（两株黄树不能同时开成一片）', () => {
  /* 腊梅 = 深冬（plumYellowShow 峰在 1 月），桂花 = 秋。两者若重叠，
     东南角与西南角会同时出现一株黄树，读作"同一品种种了两棵"。 */
  const winter = phenoChannels(doyOf(1, 20));
  const autumn = phenoChannels(doyOf(10, 1));
  assert.ok(winter.osmanthusShow < NONE && winter.plumYellowShow > 0.5,
    `冬：桂=${winter.osmanthusShow} 腊梅=${winter.plumYellowShow}`);
  assert.ok(autumn.plumYellowShow < NONE && autumn.osmanthusShow > 0.95,
    `秋：桂=${autumn.osmanthusShow} 腊梅=${autumn.plumYellowShow}`);
});

test('桂花峰值点：10/1 满开且盛夏无花', () => {
  assert.ok(phenoChannels(doyOf(10, 1)).osmanthusShow > 0.95);
  assert.ok(phenoChannels(doyOf(7, 15)).osmanthusShow < NONE, '盛夏不该有桂');
});

/* 马厩后花圃（2026-12-02 建 · 12-03 按苏式重做）：四个代表日各自只亮本季的花；叶的通道另判 */
test('花圃四季：每季代表日只亮本季的花（春 二月兰+牡丹 · 夏 萱草+绣球+蜀葵 · 秋 菊 · 冬 蜡梅+山茶+水仙+南天竹果）', () => {
  const want = {
    spring: ['gardenOrycho', 'gardenPeony'],
    summer: ['gardenDaylily', 'gardenHydrangea', 'gardenHollyhock'],
    autumn: ['gardenMum'],
    winter: ['gardenWintersweet', 'gardenCamellia', 'gardenNarcissus', 'gardenNandinaBerry'],
  };
  const keys = Object.values(want).flat();
  for (const [s, on] of Object.entries(want)){
    const p = at(s);
    for (const k of keys){
      if (on.includes(k)) assert.ok(p[k] > 0.95, `${s} ${k}=${p[k]} 应盛开`);
      else assert.ok(p[k] < NONE, `${s} ${k}=${p[k]} 不应出现`);
    }
  }
  /* 叶：蜡梅冬天落叶（只剩枝与花）、夏天满叶；牡丹叶春夏秋在、冬无；绣球叶夏秋在、冬无 */
  assert.ok(at('winter').gardenWintersweetLeaf < NONE && at('summer').gardenWintersweetLeaf > 0.95);
  for (const k of ['gardenPeonyLeaf', 'gardenHydrangeaLeaf']){
    assert.ok(at('winter')[k] < NONE, k + ' 冬无');
    assert.ok(at('summer')[k] > 0.95 && at('autumn')[k] > 0.95, k + ' 夏秋在');
  }
});
