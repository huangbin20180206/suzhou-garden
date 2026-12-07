// 纯函数单测（2026-10-15 · 完结 Phase 2）：node:test + node:assert，零新依赖、<1s。
// 为什么不用 vitest：这三处（00-config / 12a-presets）在 node 下可直接 import
// （shadow-product-gate 已有 12a 的 node import 前例），node:test 足够，不添依赖。
// ⚠️ 2b-wind 不在此列：它 import 01-materials（模块顶层建 Canvas 纹理，node 下
// document 未定义，实测 import 即抛）。风公式要测，先把公式抽成无 DOM 模块再说。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mulberry32 } from '../src/00-config.js';
import { spatialPan, spatialGain, nearestOnEllipse, spatialMix, pondEar, POND_EAR, nearestSpot } from '../src/00c-spatial.js';
import { pickTier, isMobileUA, isDebugSurface } from '../src/00a-quality.js';
import {
  mixInto, paramsAtHour, nearestTimeKey, fmtHour, weatherMutexReason,
} from '../src/12a-presets.js';

test('mulberry32：同种子序列逐位一致，不同种子首值不同', () => {
  const a = mulberry32(20260924), b = mulberry32(20260924);
  for (let i = 0; i < 5; i++) assert.equal(a(), b());
  assert.notEqual(mulberry32(1)(), mulberry32(2)());
});

test('mixInto：数值/数组线性插值，t=0 取 a、t=1 取 b', () => {
  const a = { x: 0, arr: [0, 10] }, b = { x: 10, arr: [10, 20] };
  const o0 = { x: -1, arr: [-1, -1] };
  mixInto(o0, a, b, 0);
  assert.deepEqual([o0.x, o0.arr[0], o0.arr[1]], [0, 0, 10]);
  const o1 = { x: -1, arr: [-1, -1] };
  mixInto(o1, a, b, 1);
  assert.deepEqual([o1.x, o1.arr[0], o1.arr[1]], [10, 10, 20]);
  const o5 = { x: -1, arr: [-1, -1] };
  mixInto(o5, a, b, 0.5);
  assert.deepEqual([o5.x, o5.arr[0], o5.arr[1]], [5, 5, 15]);
});

test('nearestTimeKey：边界 4.5/10/15/19.5 与 shadow-product-gate S3 同口径', () => {
  assert.equal(nearestTimeKey(4.5), 'morning');
  assert.equal(nearestTimeKey(9.99), 'morning');
  assert.equal(nearestTimeKey(10), 'noon');
  assert.equal(nearestTimeKey(14.99), 'noon');
  assert.equal(nearestTimeKey(15), 'dusk');
  assert.equal(nearestTimeKey(19.49), 'dusk');
  assert.equal(nearestTimeKey(19.5), 'night');
  assert.equal(nearestTimeKey(0), 'night');
  assert.equal(nearestTimeKey(4.49), 'night');
});

test('weatherMutexReason：互斥矩阵唯一权威口径', () => {
  assert.equal(weatherMutexReason('snow', 'winter'), null);
  assert.equal(weatherMutexReason('snow', 'summer'), '仅冬季可用');
  assert.ok(weatherMutexReason('storm', 'winter'));   // 冬季禁用狂风暴雨，原因非空即可
  assert.equal(weatherMutexReason('storm', 'summer'), null);
  assert.equal(weatherMutexReason('clear', 'summer'), null);
  assert.equal(weatherMutexReason('nope', 'summer'), null);  // 未知天气不红
});

test('paramsAtHour：24 小时逐小时无 NaN，月亮三维向量齐备', () => {
  for (let h = 0; h < 24; h++) {
    const p = paramsAtHour(h);
    assert.ok(Array.isArray(p.moonPos) && p.moonPos.length === 3, `h=${h} moonPos`);
    for (const v of p.moonPos) assert.ok(Number.isFinite(v), `h=${h} moonPos finite`);
    assert.equal(p.moonVis, 1);
    for (const k of ['sunIntensity', 'fogDensity']) {
      assert.ok(Number.isFinite(p[k]), `h=${h} ${k}`);
    }
  }
});

test('fmtHour：整点/半点/进位', () => {
  assert.equal(fmtHour(7.5), '07:30');
  assert.equal(fmtHour(12), '12:00');
  assert.equal(fmtHour(23.99), '23:59');
  assert.equal(fmtHour(23.999), '00:00');
});

/* ── 画质档位判定（2026-10-30 · 架构收口：从 02-scene 提成纯函数后才有测试网）──
   这条判据此前**没有任何测试**，而它错了也不报错：判高 ⇒ 手机按 4K 预算跑、发热降频
   更卡；判低 ⇒ 独显用户白吃低画质。两边都只在"换台机器"时才现形。 */
test('pickTier：核显/软渲染 → low（词表来自实测 UNMASKED_RENDERER_WEBGL）', () => {
  assert.equal(pickTier({ gpuName: 'ANGLE (Intel, Intel(R) Iris(R) Xe Graphics, D3D11)' }), 'low');
  assert.equal(pickTier({ gpuName: 'ANGLE (Google, Vulkan 1.0 (SwiftShader Device (Subzero)))' }), 'low');
  assert.equal(pickTier({ gpuName: 'Mesa/X.org llvmpipe (LLVM 15.0.6, 256 bits)' }), 'low');
});

test('pickTier：独显全系列（含本机 RTX 4060）→ high', () => {
  assert.equal(pickTier({ gpuName: 'ANGLE (NVIDIA, NVIDIA GeForce RTX 4060 Laptop GPU, D3D11)' }), 'high');
  assert.equal(pickTier({ gpuName: 'ANGLE (NVIDIA, NVIDIA GeForce GTX 1060, D3D11)' }), 'high');
  assert.equal(pickTier({ gpuName: 'ANGLE (AMD, Radeon RX 6800 XT Direct3D11)' }), 'high');
  assert.equal(pickTier({ gpuName: 'ANGLE (Apple, ANGLE Metal Renderer: Apple M2 Pro)' }), 'high');
});

test('pickTier：Intel Arc 独显不被通用 Intel 核显词遮蔽', () => {
  for (const gpuName of [
    'ANGLE (Intel, Intel Arc A770 Graphics, D3D11)',
    'ANGLE (Intel, Intel(R) Arc(TM) A750 Graphics, D3D11)',
    'Intel Arc B580 Graphics',
  ]) assert.equal(pickTier({ gpuName }), 'high', gpuName);
  assert.equal(pickTier({ gpuName: 'Intel(R) HD Graphics 630' }), 'low');
  assert.equal(pickTier({ gpuName: 'Intel Unknown Graphics' }), 'low');
  assert.equal(pickTier({ gpuName: 'Intel(R) Arc(TM) Graphics' }), 'low', '未识别型号的 Arc 仍保守处理');
  assert.equal(pickTier({ gpuName: 'Intel Arc 140V' }), 'low', 'Arc 核显不按 A/B 独显处理');
  assert.equal(pickTier({ gpuName: 'Intel Arc (SwiftShader fallback)' }), 'low');
  assert.equal(pickTier({ gpuName: 'Intel Arc A770', userAgent: 'Android' }), 'mid');
});

test('pickTier：手机/平板一律不超 mid（Adreno/Mali 哪个正则都不中，只能看 UA）', () => {
  assert.equal(pickTier({ gpuName: 'ANGLE (Qualcomm, Adreno (TM) 740, Vulkan)' }), 'mid');
  assert.equal(pickTier({ gpuName: 'Mali-G78 MP14' }), 'mid');
  // UA 命中移动端时，即便 GPU 名是独显词也不给 high
  assert.equal(pickTier({ gpuName: 'ANGLE (NVIDIA, NVIDIA GeForce RTX 4060)', userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)' }), 'mid');
});

test('pickTier：iPadOS 13+ 冒充 Macintosh，靠 maxTouchPoints>1 拦住', () => {
  const ipadUA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15';
  assert.equal(isMobileUA(ipadUA, 5), true);
  assert.equal(isMobileUA(ipadUA, 0), false);            // 真 Mac（触控板不会让这个值 >1）
  assert.equal(pickTier({ gpuName: 'ANGLE (Apple, Apple M1)', userAgent: ipadUA, maxTouchPoints: 5 }), 'mid');
});

test('pickTier：叫不出名字的 GPU 落 mid，不再默认 high', () => {
  assert.equal(pickTier({ gpuName: '' }), 'mid');
  assert.equal(pickTier({ gpuName: 'ANGLE (VMware, SVGA3D; bare-metal)' }), 'mid');
  assert.equal(pickTier({}), 'mid');
});

/* ── 调试接口收起（2026-10-30 · 架构收口）──
   本机永远走不到"生产分支"，不抽成纯函数就只能靠读代码觉得对。 */
test('isDebugSurface：生产域收起、本机与门禁环境展开', () => {
  // 生产：真域名的普通访问 ⇒ 收起
  assert.equal(isDebugSurface({ hostname: 'garden.example.com' }), false);
  assert.equal(isDebugSurface({ hostname: 'suzhou-garden.vercel.app' }), false);
  // 本机（老黄的日常）⇒ 展开，体验一位不变
  assert.equal(isDebugSurface({ hostname: 'localhost' }), true);
  assert.equal(isDebugSurface({ hostname: '127.0.0.1' }), true);
  assert.equal(isDebugSurface({ hostname: 'garden.localhost' }), true);
  assert.equal(isDebugSurface({ hostname: '' }), true);              // file://
  // 门禁/诊断
  assert.equal(isDebugSurface({ webdriver: true, hostname: 'garden.example.com' }), true);
  assert.equal(isDebugSurface({ search: '?debug=1', hostname: 'garden.example.com' }), true);
  // 反例：光有 ?debug=0 不算
  assert.equal(isDebugSurface({ search: '?debug=0', hostname: 'garden.example.com' }), false);
});

test('isDebugSurface：只认独立且值为 1 的 debug 查询参数', () => {
  const hostname = 'garden.example.com';
  for (const search of ['?debug=10', '?debug=11', '?nodebug=1', '?next=debug=1', '?next=%3Fdebug%3D1', '?debug=1x']){
    assert.equal(isDebugSurface({ search, hostname }), false, search);
  }
  for (const search of ['?debug=1&x=2', '?x=2&debug=1', '?%64ebug=%31']){
    assert.equal(isDebugSurface({ search, hostname }), true, search);
  }
});

/* ── 写意标注表（2026-10-30 · 内容批次）──
   表本身是数据，但它有两条会被悄悄破坏的性质：每条都要有 label 与 text（漏了
   导览会显示 "undefined"），且 id 必须与机位 id 对得上（对不上=注永远不出现）。 */
test('ARTISTIC_NOTES：每条都有 label/text，且 key 与机位 id 对得上', async () => {
  const { ARTISTIC_NOTES, artisticNoteFor } = await import('../src/16b-artistic-note.js');
  const ids = Object.keys(ARTISTIC_NOTES);
  assert.ok(ids.length >= 3, '标注表不该空');
  for (const id of ids){
    const n = ARTISTIC_NOTES[id];
    assert.ok(n && typeof n.label === 'string' && n.label.length, `${id} 缺 label`);
    assert.ok(typeof n.text === 'string' && n.text.length > 20, `${id} 的 text 太短或缺失`);
  }
  // 机位 id 的真实来源：08d 的 VIEWPOINTS。这里只校验几个确定存在的
  for (const id of ['lantern', 'stable']) assert.ok(ARTISTIC_NOTES[id], `缺 ${id} 的注`);
  assert.equal(artisticNoteFor('no-such-id'), null);   // 未登记 ⇒ null，不加也不兜底
});

/* ── QOS 相对阈值（2026-10-31 · B3）───────────────────────────────────── */
import { qosThresholds, qosVerdict, estimateRefreshHz } from '../src/00a-quality.js';

test('qosThresholds：60Hz 下恰为旧的 45 / 58（行为不变）', () => {
  assert.deepEqual(qosThresholds(60), { target: 60, down: 45, up: 58 });
  assert.deepEqual(qosThresholds(NaN), { target: 60, down: 45, up: 58 });   // 测不到按 60
});

test('qosThresholds：高刷屏封顶 60，不因跑不满 144 被判吃力', () => {
  assert.deepEqual(qosThresholds(144), { target: 60, down: 45, up: 58 });
});

test('QOS：30Hz 设备满帧运行不被误降档', () => {
  const th = qosThresholds(30);
  assert.equal(th.target, 30);
  for (const fps of [28, 29, 30, 31]) assert.notEqual(qosVerdict(fps, th), 'down', `fps ${fps}`);
  /* 真吃力（跑不到 75%）仍要降 */
  assert.equal(qosVerdict(20, th), 'down');
  /* 对照：旧的绝对阈值会把 30fps 判成降档 */
  assert.equal(qosVerdict(30, qosThresholds(60)), 'down');
});

test('qosVerdict：60Hz 边界与旧比较语义逐位一致', () => {
  const th = qosThresholds(60);
  for (let fps = 0; fps <= 75; fps++){
    const old = fps < 45 ? 'down' : fps > 58 ? 'up' : 'hold';
    assert.equal(qosVerdict(fps, th), old, `fps ${fps}`);
  }
});

test('estimateRefreshHz：第 10 百分位，暖机长帧不污染；样本不足返回 0', () => {
  const s60 = [...Array(200).fill(1 / 60), ...Array(40).fill(0.4), ...Array(30).fill(0.08)];
  assert.equal(estimateRefreshHz(s60), 60);
  assert.equal(estimateRefreshHz([...Array(100).fill(1 / 30), ...Array(20).fill(0.2)]), 30);
  assert.equal(estimateRefreshHz(Array(200).fill(1 / 144)), 144);
  assert.equal(estimateRefreshHz([1 / 60, 1 / 60]), 0);
  assert.equal(estimateRefreshHz(undefined), 0);
});

/* ── 声音空间化（2026-11-23 · 批次 #24）────────────────────────────────────
   左右搞反是最容易发生、且只有戴耳机才发现的 bug —— 平时人眼看不出来，
   所以必须在这里断言符号，而不是靠"听着像那么回事"。
   坐标口径与 11a-walk 一致：yaw=0 朝 -z，右手 +x。 */
test('spatialPan：yaw=0 时右侧源 → 正 pan、左侧源 → 负 pan（正前/正后居中）', () => {
  assert.ok(Math.abs(spatialPan(0, -5, 0)) < 1e-6, '正前');      // 正前方（朝 -z）
  assert.ok(Math.abs(spatialPan(0, 5, 0)) < 1e-6, '正后');
  assert.ok(spatialPan(5, 0, 0) > 0.99, '右手 +x');
  assert.ok(spatialPan(-5, 0, 0) < -0.99, '左手 −x');
});

test('spatialPan：贴脸声源不给方向（距离 <0.35m 时返回 0，防止贴脸时一转身满程甩）', () => {
  assert.equal(spatialPan(0.1, 0.1, 0), 0);
  assert.equal(spatialPan(-0.2, 0.2, 1.2), 0);
});

test('spatialPan：转头会翻转左右 —— yaw 与 yaw+π 对称', () => {
  const yaw = 0.6;
  assert.ok(Math.abs(spatialPan(4, -3, yaw) + spatialPan(4, -3, yaw + Math.PI)) < 0.02);
});

test('spatialGain：近处 1、远处到 floor、中间单调下降', () => {
  assert.equal(spatialGain(0, 24, 0.4), 1);
  assert.equal(spatialGain(12, 24, 0.4), 0.7);
  assert.ok(spatialGain(24, 24, 0.4) < 0.41);
  assert.ok(spatialGain(30, 24, 0.4) <= 0.4);       // 超出 maxDist 也夹在 floor
  assert.ok(spatialGain(2, 24, 0.4) > spatialGain(10, 24, 0.4), '单调');
});

test('nearestOnEllipse：点在椭圆正中心 / 外 / 内，取最近岸线且方向背离池心', () => {
  /* (0,0) 在池内（相对池心 (0,3) 的归一化距离 3/9.4 ≈ 0.32），
     最近岸线在正南（−z 侧）9.4 半轴处 ⇒ 世界 z = 3 − 9.4 = −6.4、距 (0,0) 为 6.4。 */
  const m = nearestOnEllipse(0, 0, 0, 3, 15.7, 9.4);
  assert.ok(Math.abs(m.dist - 6.4) < 1e-6, `池内 (0,0) 到南岸 6.4，得 ${m.dist}`);
  assert.ok(Math.abs(m.z - (-6.4)) < 1e-6 && Math.abs(m.x) < 1e-6, `岸点应为 (0, −6.4)，得 (${m.x}, ${m.z})`);
  const r = nearestOnEllipse(30, 3, 0, 3, 15.7, 9.4);
  assert.ok(Math.abs(r.x - 15.7) < 1e-6 && Math.abs(r.z - 3) < 1e-6, '正右岸点 (15.7,3)');
  assert.ok(r.dx < 0, 'dx 指向岸上（负方向 = 左耳方向，见空间耳）');
  const inP = nearestOnEllipse(0, 3, 0, 3, 15.7, 9.4);
  assert.ok(inP.dist > 0 && Number.isFinite(inP.dist), '正中心兜底也不返回 NaN');
});

test('spatialMix：把 pan 与 gain 合成一份（同一口径供音景与门禁）', () => {
  /* 听者在 (0,20) 朝 −z，声源 (8,6)：dx=8（右）、dz=−14（前）⇒
     pan = 8/√(8²+14²) = 8/16.12 ≈ 0.496（右耳偏强但没满）；距离 √260 ≈ 16.12。 */
  const r = spatialMix({ x: 0, z: 20, yaw: 0 }, { x: 8, z: 6 }, { maxDist: 24, floor: 0.4 });
  assert.ok(r.pan > 0.4, `右侧池岸 → 右耳，得 ${r.pan}`);
  assert.ok(r.dist > 15.5 && r.dist < 16.5, `距离 ≈16.12，得 ${r.dist}`);
  const far = spatialMix({ x: 0, z: 20, yaw: 0 }, { x: 0, z: 3 }, {});
  assert.ok(far.dist > 16, '远处岸线距离');
});

/* ── 池声听感 pondEar（2026-11-26 复核）：#24 把桥面/汀步这类"池内可走位置"算成
   "水从最近岸线传来"（增益掉到 ≈1.52、pan 甩到一侧）。锁住：椭圆内恢复 #18 口径，椭圆外与 #24 逐位相同。 */
test('pondEar：石拱桥桥面 (8.4,4.6) 在池内 ⇒ 增益 1.9、居中，任何朝向都不偏', () => {
  for (const yaw of [0, 0.7, Math.PI / 2, -2.1, Math.PI]){
    const r = pondEar(8.4, 4.6, yaw);
    assert.equal(r.inside, true);
    assert.equal(r.gain, 1.9);
    assert.equal(r.pan, 0);
  }
});
test('pondEar：岸上与 #24（nearestOnEllipse + spatialPan + 0.0562 斜率）逐位相同', () => {
  const E = POND_EAR;
  for (const [x, z, yaw] of [[0, 26, 0], [0, 26, Math.PI / 2], [-20, 3, 0.3], [30, -10, -1.2], [16, 3, 2.0], [5, 13, 0]]){
    const s = nearestOnEllipse(x, z, E.cx, E.cz, E.a, E.b);
    const r = pondEar(x, z, yaw);
    assert.equal(r.inside, false, `(${x},${z}) 应在椭圆外`);
    assert.equal(r.gain, Math.max(0.55, 1.9 - s.dist * 0.0562), `(${x},${z}) 增益`);
    assert.equal(r.pan, spatialPan(s.dx, s.dz, yaw), `(${x},${z}) pan`);
  }
});
test('pondEar：复用 out 对象（每帧调用零分配），且跨岸线增益连续', () => {
  const out = { gain: 0, pan: 0, inside: false };
  assert.equal(pondEar(0, 26, 0, out), out);
  /* 沿 x 轴从池内走到岸外：岸线 x=15.7 两侧增益差 < 0.01（池内 1.9、贴岸外 1.9−ε） */
  const a = pondEar(15.69, 3, 0, out).gain, b = pondEar(15.71, 3, 0, out).gain;
  assert.ok(Math.abs(a - b) < 0.01, `岸线处增益跳变 ${a} → ${b}`);
});

/* ── 执行效率开关 / 过渡期阴影节流（2026-11-26 · 执行效率批）───────────────────────── */
import { perfFlags, transitionShadowDue, TRANS_SHADOW_EVERY } from '../src/00a-quality.js';

test('perfFlags：缺省全关、阴影 gated、矩阵单算开；各开关只认确切写法', () => {
  assert.deepEqual({ ...perfFlags('') }, { warmPar: false, precompile: false, shadowTrans: 'gated', matrixOnce: true,
                   instancing: true, animLod: true, postFull: false });
  assert.deepEqual({ ...perfFlags('?warm=par&precompile=1&shadowtrans=all&matrix=auto') },
                   { warmPar: true, precompile: true, shadowTrans: 'all', matrixOnce: false,
                     instancing: true, animLod: true, postFull: false });
  assert.equal(perfFlags('?matrix=once').matrixOnce, true);        // 只有 auto 是逃生口
  assert.equal(perfFlags('?xmatrix=auto').matrixOnce, true);
  assert.equal(perfFlags('?warm=seq').warmPar, false);
  assert.equal(perfFlags('?precompile=0').precompile, false);
  assert.equal(perfFlags('?xwarm=par').warmPar, false);          // 别的参数名里含 warm= 不算
  assert.equal(perfFlags('?a=1&shadowtrans=gated').shadowTrans, 'gated');
  // L-04（2026-12-02）：值按 URL 规则解码；片段不参与；重复参数取第一个
  assert.equal(perfFlags('?warm=%70ar').warmPar, true);
  assert.equal(perfFlags('?instancing=%30').instancing, false);
  assert.equal(perfFlags('?x=1#warm=par').warmPar, false);
  assert.equal(perfFlags('?matrix=auto&matrix=once').matrixOnce, false);
  assert.equal(perfFlags(undefined).warmPar, false);
});

test('transitionShadowDue：all 每帧；gated 只在首帧 / 存在性变 / 末帧 / 每 N 帧兜底', () => {
  for (let f = 0; f < 20; f++) assert.equal(transitionShadowDue({ mode: 'all', frame: f }), true);
  const due = [];
  for (let f = 0; f < 18; f++) if (transitionShadowDue({ frame: f })) due.push(f);
  assert.deepEqual(due, [0, 6, 12]);                      // 60fps 下 10Hz 兜底，首帧必刷
  assert.equal(TRANS_SHADOW_EVERY, 6);
  assert.equal(transitionShadowDue({ frame: 7, presenceChanged: true }), true);
  assert.equal(transitionShadowDue({ frame: 7, done: true }), true);   // 末帧保证终态与旧版一致
  assert.equal(transitionShadowDue({ frame: 7, every: 1 }), true);
  /* 一场 3s（180 帧）过渡、存在性不变：重渲次数 180 → 30（+ 末帧 1） */
  let n = 0; for (let f = 0; f < 180; f++) if (transitionShadowDue({ frame: f, done: f === 179 })) n++;
  assert.equal(n, 31);
});

/* ── 效率批 2026-11-27：后期分级 / 动画降频 / 逃生口 ── */
import { postPlan, POST_PLAN_HIGH, animLodEvery, animLodDue } from '../src/00a-quality.js';

test('新逃生口：?instancing=0 / ?animlod=0 / ?postfx=full 各只认确切写法', () => {
  const f = perfFlags('?instancing=0&animlod=0&postfx=full');
  assert.deepEqual([f.instancing, f.animLod, f.postFull], [false, false, true]);
  assert.equal(perfFlags('?instancing=1').instancing, true);
  assert.equal(perfFlags('?postfx=lite').postFull, false);
});

test('postPlan：高档 = 改前原值；中档降 AO 分辨率/采样与 bloom；低档无 AO；full 一律高档', () => {
  assert.deepEqual({ ...postPlan('high') }, { aoScale: 0.5, aoSamples: 32, pdSamples: 16, bloomScale: 1 });
  const m = postPlan('mid');
  assert.ok(m.aoScale < POST_PLAN_HIGH.aoScale && m.aoSamples < 32 && m.bloomScale < 1);
  assert.equal(postPlan('low').aoScale, 0);
  assert.equal(postPlan('low', true), POST_PLAN_HIGH);
  assert.equal(postPlan('mid', true), POST_PLAN_HIGH);
});

test('animLodEvery / animLodDue：开关关=每帧；视锥外 4、远处 2、近处 1；相位错开', () => {
  assert.equal(animLodEvery(false, false, 999), 1);
  assert.equal(animLodEvery(true, false, 0), 4);
  assert.equal(animLodEvery(true, true, 200), 2);
  assert.equal(animLodEvery(true, true, 10), 1);
  assert.ok([0, 1, 2, 3].every(f => animLodDue(1, f)));
  assert.deepEqual([0, 1, 2, 3, 4].map(f => animLodDue(4, f, 1)), [false, false, false, true, false]);
});

/* 2026-11-28 · 莲蓬伴生梗跨组实例化：实例变换必须与旧逐个 Mesh 摆放逐字等价 */
import { podStemXform } from '../src/09b-batch.js';
test('podStemXform：花梗高 fh+0.01 不倾、蕾梗高 fh+0.08 且 rz=fx·0.06，中心在半高', () => {
  const f = podStemXform('flower', 0.4, -0.3, 0.6);
  assert.deepEqual(f, { x: 0.4, y: (0.6 + 0.01) / 2, z: -0.3, rz: 0, sy: 0.6 + 0.01 });
  const b = podStemXform('bud', -0.35, 0.2, 0.5);
  assert.deepEqual(b, { x: -0.35, y: (0.5 + 0.08) / 2, z: 0.2, rz: -0.35 * 0.06, sy: 0.5 + 0.08 });
  // 单位高几何 × sy 的顶端 = 旧几何顶端（y 中心 + 半高）
  assert.ok(Math.abs((b.y + b.sy / 2) - (0.5 + 0.08)) < 1e-12);
});

/* 2026-11-29（polish4）· 莲蓬 S 弯茎实例化：单位几何 + 实例矩阵 + 着色器横向弯折，与旧逐根 TubeGeometry 视觉接近 */
import { S_STEM, sStemCtrl, sStemUnitProfile, sStemUnitArrays, sStemInstance, injectSStemBend, S_STEM_ATTRS } from '../src/09b-batch.js';
import { THREE as T3 } from '../vendor.js';
const sStemRef = () => {
  const c = new T3.CatmullRomCurve3(sStemCtrl(S_STEM.refH, S_STEM.refOff, 0).map(p => new T3.Vector3(...p)));
  return sStemUnitProfile((t) => c.getPointAt(t).toArray());
};
test('S 弯茎：旧曲线控制点与 2026-11-08 版逐字一致（?instancing=0 旧路径不变）', () => {
  assert.deepEqual(sStemCtrl(0.9, 0.1, -0.05), [[0, -0.10, 0], [0.1 * 0.4, 0.9 * 0.36, -0.05 * 0.4], [0.1 * 0.9, 0.9 * 0.72, -0.05 * 0.9], [0.1, 0.9, -0.05]]);
});
test('S 弯茎：单位剖面两端（根 lat=0,y=0；顶 lat=1,y=1），纵向单调', () => {
  const p = sStemRef();
  assert.equal(p.length, S_STEM.segs + 1);
  assert.ok(Math.abs(p[0].lat) < 1e-9 && Math.abs(p[0].y) < 1e-9);
  assert.ok(Math.abs(p.at(-1).lat - 1) < 1e-9 && Math.abs(p.at(-1).y - 1) < 1e-9);
  for (let i = 1; i < p.length; i++) assert.ok(p[i].y > p[i - 1].y);
});
test('S 弯茎：实例化中心线与旧曲线最大偏差 < 6mm（h∈[0.7,1.05]、bend∈±0.2、lean∈±0.16，固定种子 200 组）', () => {
  const prof = sStemRef(), rnd = mulberry32(20261129);
  let worst = 0;
  for (let k = 0; k < 200; k++){
    const h = 0.7 + 0.35 * rnd(), b = -0.2 + 0.4 * rnd(), l = -0.16 + 0.32 * rnd();
    const old = new T3.CatmullRomCurve3(sStemCtrl(h, b, l).map(p => new T3.Vector3(...p))).getSpacedPoints(400);
    const t = sStemInstance(0, 0, 0, h, b, l);
    for (const q of prof){
      const v = new T3.Vector3(t.ox * q.lat, t.ty + t.sy * q.y, t.oz * q.lat);
      let d = Infinity; for (const o of old) d = Math.min(d, v.distanceTo(o));
      worst = Math.max(worst, d);
    }
  }
  assert.ok(worst < 0.006, '最大偏差 ' + worst.toFixed(4) + 'm');
});
test('S 弯茎：顶端落在莲房头 (bend, h, lean)，根在水面下 0.1', () => {
  const t = sStemInstance(3, -2, -0.4, 0.9, 0.12, -0.07);
  assert.ok(Math.abs(t.ty - (-0.5)) < 1e-12);
  assert.ok(Math.abs(t.ty + t.sy * 1 - (-0.4 + 0.9)) < 1e-12, '顶端高度 = 水面 + h');
  assert.deepEqual([t.tx + t.ox, t.tz + t.oz], [3 + 0.12, -2 - 0.07]);
});
test('S 弯茎：单位几何与旧 TubeGeometry 同拓扑（9×7 顶点、8×6×2 三角），法线水平单位长', () => {
  const a = sStemUnitArrays(sStemRef());
  assert.equal(a.position.length / 3, 9 * 7);
  assert.equal(a.index.length / 3, 8 * 6 * 2);
  const old = new T3.TubeGeometry(new T3.CatmullRomCurve3(sStemCtrl(0.85, 0.1, 0.1).map(p => new T3.Vector3(...p))), 8, 0.016, 6, false);
  assert.equal(old.attributes.position.count, a.position.length / 3);
  assert.equal(old.index.count, a.index.length);
  for (let k = 0; k < a.normal.length; k += 3){
    assert.equal(a.normal[k + 1], 0);
    assert.ok(Math.abs(Math.hypot(a.normal[k], a.normal[k + 2]) - 1) < 1e-6);
    assert.ok(Math.abs(Math.hypot(a.position[k], a.position[k + 2]) - S_STEM.r) < 1e-6, '截面半径 = 旧管半径');
  }
});
test('injectSStemBend：声明属性、弯折插在 begin_vertex 之后且只在实例化下生效、幂等；默认属性值为 0', () => {
  const vs = 'void main(){\n#include <begin_vertex>\nfoo();\n}';
  const out = injectSStemBend(vs);
  assert.match(out, /^attribute float aLat;\nattribute vec2 aStemOff;\n/);
  assert.ok(out.indexOf('#include <begin_vertex>') < out.indexOf('transformed.xz += aStemOff * aLat;'));
  assert.ok(out.indexOf('transformed.xz') < out.indexOf('foo();'), '在后续注入（风摆）之前');
  assert.match(out, /#ifdef USE_INSTANCING\n {2}transformed\.xz \+= aStemOff \* aLat;\n#endif/);
  assert.equal(injectSStemBend(out), out);
  assert.deepEqual(S_STEM_ATTRS, { aLat: [0], aLatSlope: [0], aStemOff: [0, 0] });
});
test('S 弯茎接线（静态）：缓存键加 |sstem、阴影用注入过的 customDepthMaterial、名字/noMerge/折射层、?instancing=0 回 TubeGeometry', async () => {
  const fs = await import('node:fs');
  const s = fs.readFileSync(new URL('../src/06m-banana.js', import.meta.url), 'utf8');
  assert.match(s, /customProgramCacheKey = \(\) => \(prevKey \? prevKey\.call\(mat\) : ''\) \+ '\|sstem'/);
  assert.match(s, /im\.customDepthMaterial = sStemDepthMat\(\)/);
  assert.match(s, /im\.name = 'podStem'; im\.castShadow = im\.receiveShadow = true; im\.userData\.noMerge = true;/);
  assert.match(s, /markUnderwater\(im\);/);
  assert.match(s, /if \(POD_INST\) POD_S_Q\.push\(\{ x, z, h, bend, lean \}\);/);
  assert.match(s, /if \(!POD_INST\)\{\n {2}const stemCurve = new THREE\.CatmullRomCurve3\(sStemCtrl\(h, bend, lean\)/);
  assert.match(s, /new THREE\.TubeGeometry\(stemCurve, 8, 0\.016, 6, false\)/);
});

/* 2026-11-29（polish4）· 泳龟 / 鸭降频：攒 dt 不漂移、耦合帧强制轮到、逃生口下逐帧 */
import { animLodAccum } from '../src/00a-quality.js';
test('animLodAccum：轮到时一次推进，总推进量 = 逐帧之和；force 视同轮到；全轮到时 step ≡ dt', () => {
  const rnd = mulberry32(1129), st = {};
  let sum = 0, ref = 0;
  for (let f = 0; f < 500; f++){
    const dt = 0.008 + 0.02 * rnd();
    ref += dt;
    sum += animLodAccum(st, dt, animLodDue(4, f, 1));
  }
  sum += animLodAccum(st, 0, true);
  assert.ok(Math.abs(sum - ref) < 1e-9, '无漂移');
  const s2 = {};
  assert.equal(animLodAccum(s2, 0.1, false), 0);
  assert.ok(Math.abs(animLodAccum(s2, 0.1, false, true) - 0.2) < 1e-12, 'force 带出攒下的');
  const s3 = {};
  for (const dt of [0.01, 0.02, 0.03]) assert.equal(animLodAccum(s3, dt, animLodDue(animLodEvery(false, false, 999), 7)), dt, '?animlod=0 ⇒ 逐帧');
});
test('泳龟 / 鸭降频接线（静态）：泳龟留尾迹那帧强制轮到、涟漪判据只算一次；鸭同走 animLodCheck', async () => {
  const fs = await import('node:fs');
  const s = fs.readFileSync(new URL('../src/11-loop.js', import.meta.url), 'utf8');
  const a = s.indexOf('for (let ti = 0; ti < swimTurtles.length; ti++){'), b = s.indexOf('for (let di = 0; di < swimDucks.length; di++){');
  assert.ok(a > 0 && b > a, '两段循环都在');
  const turtle = s.slice(a, b), duck = s.slice(b, b + 900);
  assert.match(turtle, /const wakeDue = TURTLE_WAKE\.on && tw\.visible && t >= \(d\.wakeAt \|\| 0\);/);
  assert.match(turtle, /animLodAccum\(d, dt, animLodCheck\([^;]*\), wakeDue\)/);
  assert.match(turtle, /if \(wakeDue\)\{\n\s*spawnRipple\(/);
  assert.equal((turtle.match(/TURTLE_WAKE\.on/g) || []).length, 1, '涟漪判据只算一次');
  assert.match(duck, /animLodAccum\(d, dt, animLodCheck\(/);
  assert.ok(s.indexOf('animLodBegin();') < a, 'animLodBegin 在本帧降频判定之前');
});

test('nearestSpot：最近点下标、平手取先、空表 -1（叶鼓声源选择，2026-12-07）', () => {
  const S = [{ x: 0, z: 0 }, { x: 10, z: 0 }, { x: 10, z: 0 }];
  assert.equal(nearestSpot(1, 1, S), 0);
  assert.equal(nearestSpot(9, 0, S), 1);
  assert.equal(nearestSpot(5, 0, S), 0, '等距取先');
  assert.equal(nearestSpot(0, 0, []), -1);
  assert.equal(nearestSpot(0, 0, null), -1);
});
