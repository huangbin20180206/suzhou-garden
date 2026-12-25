// @guards: src/11e-postcard.js, src/11-loop.js
// 明信片模块（2026-11-28 从 11-loop 移出）的搬家不变量：
//   ① 工厂零 import、调用零 Math.random 消耗（11-loop 原位建实例 ⇒ 随机流顺序不变）
//   ② 活绑定（windClock / waterSurface）走取值函数：长曝堆积期间每帧读到推进后的时钟
//   ③ 11-loop 保留同名导出包装 + HOOKS 登记，门禁入口（__garden / seasonsLayout）不变
//   ④ 闲章（2026-12-07）：sealLayout 按字数排版（篆刻右起竖读）；印文由注入的 getSeal 钤印时取
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createPostcards, sealLayout, termLineOf, todayEventsOf, shouldStampToday, pickSavePath, TODAY_STAMP_AT } from '../src/11e-postcard.js';

const read = (rel) => fs.readFileSync(new URL('../' + rel, import.meta.url), 'utf8');
const strip = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');

/* 最小 DOM / 渲染替身：只够长曝光路径同步跑完（canvas 2d 全部空操作）。 */
function fakeCanvas(){
  const g = new Proxy({}, { get: (t, k) => (k in t ? t[k] : () => ({ data: new Uint8ClampedArray(16) })), set: (t, k, v) => { t[k] = v; return true; } });
  return { width: 8, height: 8, getContext: () => g, toDataURL: () => 'data:image/png;base64,AA' };
}

function deps(){
  let clock = 0; const seen = []; const ws = { userData: {} };
  const uni = () => ({ value: 0 });
  const d = {
    ENV: { cur: { rainAmount: 0 }, season: 'summer', weather: 'clear' }, ENV_SEASON: { summer: { label: '夏' } },
    MIST: { uTime: uni() }, WIND: { uTime: uni(), uRain: uni() },
    advanceWindClock: (a) => { clock += a; }, getWindClock: () => clock,
    composer: { render: () => { seen.push({ wind: d.WIND.uTime.value, reflect: ws.userData.reflectEveryFrame }); } },
    renderer: { domElement: fakeCanvas() },
    skyMesh: { material: { uniforms: { uTime: uni(), uStarRot: uni() } } },
    rainbowMesh: { material: { uniforms: { uTime: uni() } } },
    waterNormalTex: { offset: { x: 0, y: 0 } }, getWaterSurface: () => ws,
    setEnv: () => {}, settleEnv: () => {}, timeLabelNow: () => '午', weatherTag: () => '晴',
  };
  return { d, seen, ws, clock: () => clock };
}

test('① 零非纯函数 import，工厂调用零 Math.random', () => {
  /* 2026-12-09（polish15）：本条原为"零 import"，但 polish14 起本模块已有两条例外 import ——
     12j-solarterm（纯函数，不碰 THREE/DOM、不耗随机）与 00c-ux（零依赖常量表）。
     原断言从那时起就是**红的**，一直没人发现（本单测不在日常三连里跑）。
     现在校验的才是真正要守的性质：只许从这两个纯/零依赖模块 import。 */
  const imports = [...strip(read('src/11e-postcard.js')).matchAll(/from\s+['"]([^'"]+)['"]/g)].map(m => m[1]);
  const ALLOWED = new Set(['./12j-solarterm.js', './00c-ux.js']);
  assert.deepEqual(imports.filter(p => !ALLOWED.has(p)), [], '叶子模块只许 import 纯函数/零依赖模块');
  const orig = Math.random; let n = 0;
  Math.random = () => { n++; return orig(); };
  try { createPostcards(deps().d); } finally { Math.random = orig; }
  assert.equal(n, 0);
});

test('② 长曝堆积读取活时钟与活水面，结束后复位', () => {
  const g = globalThis.document;
  globalThis.document = { createElement: () => fakeCanvas() };
  try {
    const { d, seen, ws, clock } = deps();
    const PC = createPostcards(d);
    const cfg = PC.lxpConfig();
    const url = PC.longExposureData();
    assert.match(url, /^data:image\/png/);
    assert.equal(seen.length, cfg.frames);
    assert.ok(seen.every(s => s.reflect === true), '堆积期间反射每帧刷新');
    assert.ok(seen[seen.length - 1].wind > seen[0].wind, '风时钟逐帧推进（不是快照）');
    assert.ok(Math.abs(clock() - cfg.frames * cfg.dt) < 1e-9);
    assert.equal(ws.userData.reflectEveryFrame, false);
    assert.equal(d.skyMesh.material.uniforms.uStarRot.value, 0, '星野旋转归零');
    cfg.frames = 1;
    assert.notEqual(PC.lxpConfig().frames, 1, 'lxpConfig 返回副本');
  } finally { globalThis.document = g; }
});

test('③ 11-loop 包装与 HOOKS 登记保留（批一百零六：包装/实例搬入 11p-postcard-preview.js，两卷同查）', () => {
  const loop = read('src/11-loop.js');
  const pv = read('src/11p-postcard-preview.js');
  for (const name of ['queuePostcard', 'longExposureData', 'queueLongExposurePostcard', 'seasonsLayout', 'seasonsPostcardData', 'takeSeasonsPostcard']){
    const inLoop = new RegExp('(export function |const \\{[^}]*\\b)' + name + '(\\b|\\()').test(loop);
    const inPv = new RegExp('function ' + name + '\\(').test(pv);
    assert.ok(inLoop || inPv, name + ' 导出包装缺失（11-loop / 11p 皆无）');
  }
  for (const h of ['HOOKS.postcard = queuePostcard;', 'HOOKS.longExposure = queueLongExposurePostcard;', 'HOOKS.postcardSeasons = takeSeasonsPostcard;', 'HOOKS.postcardSeasonsData = seasonsPostcardData;'])
    assert.ok(loop.includes(h), h);
  assert.ok(pv.includes('getWindClock: () => ctx.windClock') && pv.includes('getWaterSurface: () => ctx.waterSurface'));
  const code = strip(read('src/11e-postcard.js'));
  assert.ok(!/[^.\w]windClock\b/.test(code) && !/[^.\w]waterSurface\b/.test(code), '模块内不得裸读活绑定');
});

test('④ 闲章排版：1 居中 / 2 竖排 / 3 右一左二 / 4 田字右起竖读', () => {
  const one = sealLayout('印');
  assert.equal(one.length, 1);
  assert.deepEqual([one[0].x, one[0].y], [0, 0]);
  assert.ok(one[0].fs > 0.5, '单字是大字');
  const two = sealLayout('云根');
  assert.deepEqual(two.map(c => c.ch), ['云', '根']);
  assert.ok(two.every(c => c.x === 0) && two[0].y < 0 && two[1].y > 0, '一列自上而下');
  assert.ok(two.every(c => c.fs === 0.42) && Math.abs(two[1].y - two[0].y - 0.46) < 1e-12, '两字尺寸与改版前固定「云根」一致');
  const three = sealLayout('苏州园');
  assert.ok(three[0].x > 0 && three[0].y === 0 && three[0].sy > 1, '首字独占右列（拉长）');
  assert.ok(three[1].x < 0 && three[2].x < 0 && three[1].y < three[2].y, '后两字左列自上而下');
  const four = sealLayout('甲乙丙丁');
  const at = (ch) => four.find(c => c.ch === ch);
  assert.ok(at('甲').x > 0 && at('甲').y < 0, '右上');
  assert.ok(at('乙').x > 0 && at('乙').y > 0, '右下');
  assert.ok(at('丙').x < 0 && at('丙').y < 0, '左上');
  assert.ok(at('丁').x < 0 && at('丁').y > 0, '左下');
  assert.equal(sealLayout('一二三四五').length, 4, '超长兜底截 4');
  assert.deepEqual(sealLayout(''), []);
  for (const t of ['印', '云根', '苏州园', '甲乙丙丁']){
    for (const c of sealLayout(t)){
      const hx = c.fs / 2, hy = c.fs * c.sy / 2;
      assert.ok(Math.abs(c.x) + hx <= 0.5 && Math.abs(c.y) + hy <= 0.5, t + ' 的「' + c.ch + '」不出印面');
    }
  }
});

test('④′ 钤印时取注入的 getSeal；未注入回落「云根」', () => {
  const g0 = globalThis.document;
  const texts = [];
  const mk = () => {
    const g = new Proxy({}, { get: (t, k) => (k in t ? t[k] : (k === 'fillText' ? (s) => texts.push(s) : () => ({ data: new Uint8ClampedArray(16) }))), set: (t, k, v) => { t[k] = v; return true; } });
    return { width: 64, height: 64, getContext: () => g, toDataURL: () => 'data:image/png;base64,AA' };
  };
  globalThis.document = { createElement: () => mk() };
  try {
    let calls = 0;
    const { d } = deps();
    d.renderer = { domElement: mk() };
    d.getSeal = () => { calls++; return { text: '黄氏', style: 'zhu' }; };
    createPostcards(d).postcardData();
    assert.equal(calls, 1, '每张明信片钤印时读一次');
    assert.ok(texts.includes('黄') && texts.includes('氏'), '钤上的是自定印文');
    texts.length = 0;
    const { d: d2 } = deps();
    d2.renderer = { domElement: mk() };
    createPostcards(d2).postcardData();
    assert.ok(texts.includes('云') && texts.includes('根'), '未注入 ⇒ 云根');
  } finally { globalThis.document = g0; }
});

/* ── ⑤ 题款节气 / 今日所遇的**字符串**断言（2026-12-09 · polish15）──
   此前这两处只有像素门禁（postcard-guard 比四个季节格子的平均色），
   文字到底是什么没有任何测试看着 —— 改一个错字、把节气名换成邻节气、把「今日所遇」
   截断到 4 条，全部门禁都不会红。抽成纯函数后在这里钉死。 */
test('⑤ 题款节气：钉日 → 稳定字符串（名称 · 候）', () => {
  /* 北京正午的 UTC 表示（parseRealSeasonParam 的算法：Date.UTC(y, m-1, d, 4)） */
  assert.equal(termLineOf(new Date(Date.UTC(2026, 11, 9, 4))), '大雪 · 鹖鴠不鸣');
  assert.equal(termLineOf(new Date(Date.UTC(2026, 5, 21, 4))), '夏至 · 鹿角解');
  /* 格式契约：中文名 · 空格 · 中文字 · 中间那个间隔号是 U+00B7 */
  assert.match(termLineOf(new Date(Date.UTC(2026, 11, 9, 4))), /^[\u4e00-\u9fa5]{2} · [\u4e00-\u9fa5]+$/);
  /* 坏输入不许抛：明信片不能因为题款算不出来就整张画不出来 */
  assert.equal(termLineOf(new Date('not a date')), '');
});

test('⑤′ 今日所遇：同日取前 3 条，跨日/坏值全空', () => {
  const today = '2026-12-09';
  assert.deepEqual(todayEventsOf({ d: today, e: ['迎宾客', '见奉茶', '听雨', '看烟花'] }, today),
    ['迎宾客', '见奉茶', '听雨'], '最多 3 条，按写入顺序');
  assert.deepEqual(todayEventsOf({ d: '2026-12-08', e: ['迎宾客'] }, today), [], '跨日作废');
  assert.deepEqual(todayEventsOf(null, today), [], '没存过');
  assert.deepEqual(todayEventsOf({ d: today, e: 'not-an-array' }, today), [], '坏值当空');
  assert.deepEqual(todayEventsOf({ d: today, e: [] }, today), [], '空数组');
});

/* ── ⑥ 带走的东西（2026-12-09 · polish16）：今日小印判据 + 存图分流 ──
   这两条都是纯函数，不碰 navigator/DOM —— 能力探测的结果由调用方传进来。
   为什么要单测：`pickSavePath` 一旦判错（比如把"桌面 Chrome 有 share"当成能分享文件），
   后果是用户点了「明信片」弹出一个很怪的系统面板、相册里却什么都没有。 */
test('⑥ 今日小印：满 3 事才钤', () => {
  assert.equal(TODAY_STAMP_AT, 3);
  assert.equal(shouldStampToday(['迎宾客']), false);
  assert.equal(shouldStampToday(['迎宾客', '见奉茶']), false);
  assert.equal(shouldStampToday(['迎宾客', '见奉茶', '听雨']), true, '3 事 ⇒ 钤');
  assert.equal(shouldStampToday(['a', 'b', 'c', 'd', 'e', 'f']), true);
});
test('⑥′ 今日小印：坏输入不抛、?stamp=0 能关', () => {
  assert.equal(shouldStampToday(null), false);
  assert.equal(shouldStampToday(undefined), false);
  assert.equal(shouldStampToday('not-an-array'), false);
  assert.equal(shouldStampToday([]), false);
  assert.equal(shouldStampToday(['a', 'b', 'c'], { off: true }), false, '?stamp=0 ⇒ 不钤');
  /* 阈值可覆盖（给将来的"满 N 事"留口子，也让这条断言不依赖 3 这个数字本身） */
  assert.equal(shouldStampToday(['a', 'b'], { at: 2 }), true);
});

test('⑥″ 存图分流：share 文件 > 剪贴板 > 下载', () => {
  assert.equal(pickSavePath({ canShareFiles: true, canClipboardImg: true }), 'share', '首选 share 文件');
  assert.equal(pickSavePath({ canShareFiles: false, canClipboardImg: true }), 'clipboard');
  assert.equal(pickSavePath({ canShareFiles: false, canClipboardImg: false }), 'download');
  assert.equal(pickSavePath({}), 'download', '什么都没探测到 ⇒ 下载');
  assert.equal(pickSavePath(null), 'download', '坏入参不抛');
  /* ⚠️ 核心：桌面 Chrome 的 navigator.share 存在，但对 files 返回 false。
     判据必须是 canShareFiles，不能是"有没有 share" —— 这条断言把那个坑钉死。 */
  assert.equal(pickSavePath({ canShare: true, canShareFiles: false, canClipboardImg: false }), 'download',
    '只有 share 不能分享文件 ⇒ 不走 share（桌面会弹怪面板）');
});
