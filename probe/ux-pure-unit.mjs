// 交互体验纯函数单测（2026-11-24 · 第 4 批）· node --test probe/ux-pure-unit.mjs
// 守 src/00c-ux.js：分享链接编解码 / 省电降档判据 / 减弱动效开关 / 音量持久化 /
// 驻足卡冷却与关闭手势 / 触屏摇杆死区与曲线 / 首访小红点记账。零浏览器、<0.2s。
// 为什么能在 node 里跑：00c-ux 没有任何 import、模块期只做 typeof 兜底的探测（见其头注释）。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  parseMotionParam, resolveReducedMotion, MOTION, autoFlyDur, REDUCED_FLY_DUR, lightningFlashGain,
  batteryShouldDowngrade, parseSoundPrefs, serializeSoundPrefs, parseSeen, serializeSeen, SEEN_ENTRIES,
  VISTA_COOLDOWN_MS, vistaMayShow, classifyCardGesture, pickVistaSpot, VISTA_HOLD_MS, touchLookGain, TOUCH_LOOK_BASE, walkHintMode, walkHintVerdict, WALK_HINT,
  stickResponse, combineMove, STICK_RADIUS, STICK_DEAD,
  encodeView, decodeView, isHelpToggleKey,
  isZenToggleKey, parseMotesParam, sunMoteOpacity, CURATED_SCENES, findCuratedScene,
  SEAL_DEFAULT, sanitizeSealText, normalizeSealStyle, parseSealPrefs, serializeSealPrefs, parseSealParam, resolveSeal,
  demoSealChars, sealOrder, FLOWER_MONTHS, doyOfAngle, angleOfDoy,
  fwWordSanitize, fwWordCount, demoStatsLine, DEMO_STATS, demoStepFilter, DEMO_STEP_FLAGS, demoDriftOn,
} from '../src/00c-ux.js';

const OPTS = { seasons:['spring','summer','autumn','winter'],
               weathers:['clear','storm','afterrain','snow','mist','drizzle','snowclear'] };

test('分享链接：编码再解码 = 原景（精度 2 位）', () => {
  const v = { season:'autumn', hour:17.256, weather:'mist', doy:290,
              cam:[12.304, 4.6, 18], tgt:[0, 3.6, -12.004] };
  const h = encodeView(v);
  assert.match(h, /^v=1&s=autumn&h=17\.26&w=mist&d=290&c=12\.30,4\.60,18\.00&t=0\.00,3\.60,-12\.00$/);
  const d = decodeView('#' + h, OPTS);
  assert.deepEqual(d, { season:'autumn', weather:'mist', hour:17.26, doy:290,
                        cam:[12.3, 4.6, 18], tgt:[0, 3.6, -12] });
});

test('分享链接：时辰取模到 [0,24)，没有机位就不写 c/t', () => {
  assert.equal(encodeView({ season:'summer', hour:24.5, weather:'clear' }), 'v=1&s=summer&h=0.50&w=clear');
  assert.equal(encodeView({ hour:-1 }), 'v=1&h=23.00');
});

test('分享链接：接近午夜的时辰在量化后仍落在 [0,24)，往返保留时辰', () => {
  for (const hour of [23.999, -0.001, 47.999, -24.001]){
    const hash = encodeView({ hour });
    assert.equal(hash, 'v=1&h=0.00', String(hour));
    assert.deepEqual(decodeView('#' + hash, OPTS), { hour:0 });
  }
  assert.deepEqual(decodeView(encodeView({ hour:23.994 }), OPTS), { hour:23.99 });
  for (let i = 0; i < 1440; i++){
    const hour = i / 60;
    const out = decodeView(encodeView({ hour }), OPTS);
    assert.ok(out && out.hour >= 0 && out.hour < 24, String(hour));
    const diff = Math.abs(out.hour - hour);
    assert.ok(Math.min(diff, 24 - diff) <= 0.005001, `时辰 ${hour} 往返误差`);
  }
});

test('分享链接：非法值逐项丢弃、绝不抛错，全坏 ⇒ null', () => {
  assert.equal(decodeView('', OPTS), null);
  assert.equal(decodeView('#', OPTS), null);
  assert.equal(decodeView('#s=autumn', OPTS), null, '没有 v=1 不认');
  assert.equal(decodeView('#v=2&s=autumn', OPTS), null, '未知版本不认');
  assert.equal(decodeView('#v=1&s=constructor&w=__proto__', OPTS), null, '原型键不能混进来');
  assert.equal(decodeView('#v=1&h=25', OPTS), null);
  assert.equal(decodeView('#v=1&h=NaN&d=0&d=999', OPTS), null);
  assert.equal(decodeView('#v=1&c=1,2,3', OPTS), null, '只有机位没有目标点 ⇒ 丢');
  assert.equal(decodeView('#v=1&c=1,2,3&t=1,2,3', OPTS), null, '机位与目标点重合 ⇒ 丢');
  assert.equal(decodeView('#v=1&c=9999,2,3&t=0,0,0', OPTS), null, '越界');
  assert.equal(decodeView('#v=1&c=1e3,2,3&t=0,0,0', OPTS), null, '科学计数法不收');
  assert.equal(decodeView('#v=1&w=%E0%A4%A', OPTS), null, '坏的 % 编码不抛');
  assert.equal(decodeView('#v=1&s=' + 'x'.repeat(500), OPTS), null, '超长不解析');
  assert.equal(decodeView(null, OPTS), null);
  assert.deepEqual(decodeView('#v=1&s=winter&w=bogus&h=6.5', OPTS), { season:'winter', hour:6.5 }, '坏一个丢一个');
});

test('分享链接：与现有查询参数（tier/debug/intro/walkback…）互不干扰', () => {
  /* 分享走 hash；查询串里写什么 decodeView 都看不见（它只吃 hash 字符串） */
  assert.equal(decodeView('?tier=low&walkback=0', OPTS), null);
  assert.equal(parseMotionParam('?tier=low&motion=1&debug=1'), true);
});

test('减弱动效：?motion=1 强开、?motion=0 强关、其余跟系统', () => {
  assert.equal(parseMotionParam('?motion=1'), true);
  assert.equal(parseMotionParam('?a=1&motion=0'), false);
  assert.equal(parseMotionParam('?motion=2'), null);
  assert.equal(parseMotionParam('?motion=10'), null);
  assert.equal(parseMotionParam('?emotion=1'), null);
  assert.equal(parseMotionParam(''), null);
  assert.equal(resolveReducedMotion(true, true), false, 'URL 强开压过系统设置');
  assert.equal(resolveReducedMotion(false, false), true);
  assert.equal(resolveReducedMotion(null, true), true);
  assert.equal(resolveReducedMotion(null, false), false);
  assert.equal(MOTION.reduced, false, 'node 下无 matchMedia ⇒ 默认不减弱');
});

test('减弱动效：只有自动运镜直切、闪电泛白压到 25%', () => {
  assert.equal(autoFlyDur(1.4, 'tour', true), REDUCED_FLY_DUR);
  assert.equal(autoFlyDur(1.4, 'season-demo', true), REDUCED_FLY_DUR);
  assert.equal(autoFlyDur(1.4, 'manual', true), 1.4, '用户自己点的机位照飞');
  assert.equal(autoFlyDur(1.4, 'tour', false), 1.4);
  assert.equal(lightningFlashGain(true), 0.25);
  assert.equal(lightningFlashGain(false), 1);
});

test('省电降档：<20% 且未充电才降，读数不可信一律不降', () => {
  assert.equal(batteryShouldDowngrade({ level:0.19, charging:false }), true);
  assert.equal(batteryShouldDowngrade({ level:0.2, charging:false }), false, '恰好 20% 不降');
  assert.equal(batteryShouldDowngrade({ level:0.05, charging:true }), false, '充电中不降');
  assert.equal(batteryShouldDowngrade({ level:0.05 }), false, 'charging 未知不降');
  assert.equal(batteryShouldDowngrade({ level:NaN, charging:false }), false);
  assert.equal(batteryShouldDowngrade({ level:-1, charging:false }), false);
  assert.equal(batteryShouldDowngrade({ level:'0.1', charging:false }), false);
  assert.equal(batteryShouldDowngrade(null), false);
  assert.equal(batteryShouldDowngrade({ level:0.3, charging:false }, 0.5), true, '阈值可传');
});

test('音景偏好：往返一致；坏值退默认（满音量、关）', () => {
  assert.deepEqual(parseSoundPrefs(serializeSoundPrefs({ vol:0.37, on:true })), { vol:0.37, on:true });
  assert.deepEqual(parseSoundPrefs(serializeSoundPrefs({ vol:0, on:false })), { vol:0, on:false });
  assert.deepEqual(parseSoundPrefs(null), { vol:1, on:false });
  assert.deepEqual(parseSoundPrefs('{oops'), { vol:1, on:false });
  assert.deepEqual(parseSoundPrefs('"str"'), { vol:1, on:false });
  assert.deepEqual(parseSoundPrefs('{"v":250,"on":"yes"}'), { vol:1, on:false }, '越界夹紧、on 只认 true');
  assert.deepEqual(parseSoundPrefs('{"v":-5,"on":true}'), { vol:0, on:true });
  assert.equal(serializeSoundPrefs({ vol:NaN, on:0 }), '{"v":100,"on":false}');
});

test('首访小红点：只记已知入口、顺序稳定', () => {
  const s = parseSeen('["walk","bogus","hour","walk"]');
  assert.deepEqual([...s].sort(), ['hour', 'walk']);
  assert.equal(serializeSeen(new Set(['walk', 'drawer'])), '["drawer","walk"]');
  assert.equal(parseSeen('nope').size, 0);
  assert.equal(parseSeen('{"a":1}').size, 0);
  assert.ok(SEEN_ENTRIES.includes('sound') && SEEN_ENTRIES.includes('shot'));
});

test('驻足卡：本轮弹过不弹；主动关掉后冷却期内不弹，冷却过了可弹', () => {
  const cooldown = new Map([['远香堂', 1000 + VISTA_COOLDOWN_MS]]);
  assert.equal(vistaMayShow('远香堂', { visited:new Set(), idx:1, cooldown, now:1000 }), false);
  assert.equal(vistaMayShow('远香堂', { visited:new Set(), idx:1, cooldown, now:1000 + VISTA_COOLDOWN_MS - 1 }), false);
  assert.equal(vistaMayShow('远香堂', { visited:new Set(), idx:1, cooldown, now:1000 + VISTA_COOLDOWN_MS }), true);
  assert.equal(vistaMayShow('荷风四面', { visited:new Set([2]), idx:2, cooldown, now:0 }), false);
  assert.equal(vistaMayShow('荷风四面', { visited:new Set([1]), idx:2, cooldown, now:0 }), true);
});

test('驻足卡手势：卡上下滑 / 卡外轻点才关，走路拖动不误关', () => {
  const d = (x, y, t, onCard) => ({ x, y, t, onCard });
  assert.equal(classifyCardGesture(d(300, 600, 0, true), { x:305, y:660, t:200 }), 'swipe');
  assert.equal(classifyCardGesture(d(300, 600, 0, true), { x:360, y:640, t:200 }), null, '斜划为主不算');
  assert.equal(classifyCardGesture(d(300, 600, 0, true), { x:300, y:560, t:200 }), null, '上滑不算');
  assert.equal(classifyCardGesture(d(300, 600, 0, true), { x:302, y:603, t:100 }), null, '卡上轻点不算（卡上点是透传给转头的）');
  assert.equal(classifyCardGesture(d(100, 300, 0, false), { x:104, y:303, t:180 }), 'tap');
  assert.equal(classifyCardGesture(d(100, 300, 0, false), { x:104, y:303, t:900 }), null, '长按不算');
  assert.equal(classifyCardGesture(d(100, 300, 0, false), { x:100, y:240, t:200 }), null, '摇杆拖动不算');
  assert.equal(classifyCardGesture(null, { x:0, y:0, t:0 }), null);
});

test('摇杆：死区内静止；推满全速；中间是模拟量且单调', () => {
  const R = STICK_RADIUS;
  const jitter = stickResponse(3, -2);
  assert.equal(jitter.mag, 0, '指尖 3px 抖动不再是全速');
  assert.equal(jitter.f, 0); assert.equal(jitter.r, 0);
  assert.ok(stickResponse(0, -R * STICK_DEAD).mag < 1e-9, '死区边界 ≈ 0（连续，无台阶）');
  const full = stickResponse(0, -R * 2);
  assert.ok(Math.abs(full.f - 1) < 1e-12 && Math.abs(full.r) < 1e-12, '上推到底 = 全速前进');
  assert.deepEqual([full.kx, full.ky], [0, -1], '旋钮夹在圆内');
  const half = stickResponse(R * 0.6, 0);
  assert.ok(half.r > 0.2 && half.r < 0.6 && half.f === 0, '半推 = 部分速度（右）');
  let prev = 0;
  for (let px = 0; px <= R; px += 2){
    const m = stickResponse(0, -px).mag;
    assert.ok(m >= prev - 1e-12, '单调不减'); prev = m;
  }
  assert.equal(stickResponse(NaN, 0).mag, 0);
});

test('合成移动：键盘单键 / 斜向模长 = 1（与旧手感一致），摇杆半推保留', () => {
  assert.deepEqual(combineMove(1, 0), { f:1, r:0, mag:1 });
  const diag = combineMove(1, 1);
  assert.ok(Math.abs(Math.hypot(diag.f, diag.r) - 1) < 1e-12 && diag.mag === 1);
  const kbPlusStick = combineMove(1 + 0.5, 0);
  assert.equal(kbPlusStick.mag, 1, '键盘 + 摇杆叠加不超速');
  assert.deepEqual(combineMove(0.4, 0), { f:0.4, r:0, mag:0.4 });
  assert.deepEqual(combineMove(0, 0), { f:0, r:0, mag:0 });
});

/* ── 驻足点选择（2026-11-26 · 复核②）──────────────────────────────────────── */
/* 沿 x=0 从院中往北走进远香堂，1.2m/s、60fps；返回每张卡第一次弹出时的 z。 */
function walkNorth(spots, { z0 = 0, z1 = -11, v = 1.2 } = {}){
  const visited = new Set(), first = {};
  let current = -1, shownAt = -Infinity;
  for (let t = 0, z = z0; z >= z1; t += 1000 / 60, z -= v / 60){
    const i = pickVistaSpot(spots, 0, z, { visited, cooldown: new Map(), now: t, current, shownAt });
    if (i >= 0){ visited.add(i); current = i; shownAt = t; if (!(spots[i].name in first)) first[spots[i].name] = z; }
  }
  return first;
}
test('驻足点：旧几何（匾 −8.9 / 堂 −12 同 3.5m）——远香堂卡要进门 1.6m 才弹（复现）', () => {
  /* 旧规则 = "全表最近一条"在半径内且可弹；用 hold=0、只在最近点上判来复现 */
  const spots = [{ x:0, z:-8.9, r:3.5, name:'堂匾' }, { x:0, z:-12, r:3.5, name:'远香堂' }];
  const visited = new Set(); let hallZ = null;
  for (let z = 0; z >= -11; z -= 0.02){
    const d = spots.map(s => Math.abs(z - s.z)); const i = d[0] <= d[1] ? 0 : 1;
    if (d[i] <= 3.5 && !visited.has(i)){ visited.add(i); if (i === 1) hallZ = z; }
  }
  assert.ok(hallZ < -10.4, `旧规则远香堂卡在 z=${hallZ}`);
});
test('驻足点：新几何 + 新规则 —— 上台阶先读匾、到门槛讲堂，两卡都在进门前弹出', () => {
  const spots = [{ x:0, z:-6.9, r:3.0, name:'堂匾' }, { x:0, z:-12, r:3.5, name:'远香堂' }];
  const f = walkNorth(spots);
  assert.ok(f['堂匾'] <= -3.8 && f['堂匾'] > -4.0, `匾 z=${f['堂匾']}`);
  assert.ok(f['远香堂'] !== undefined && f['远香堂'] > -9.6, `远香堂 z=${f['远香堂']}（前檐 −8.8）`);
  assert.ok(f['远香堂'] < f['堂匾']);
});
test('驻足点：正在显示的卡 hold 内不被相邻点顶掉；hold 过后才换', () => {
  const spots = [{ x:0, z:0, r:3, name:'a' }, { x:1, z:0, r:3, name:'b' }];
  const visited = new Set([0]);
  assert.equal(pickVistaSpot(spots, 0.9, 0, { visited, current:0, shownAt:0, now:VISTA_HOLD_MS - 1 }), -1);
  assert.equal(pickVistaSpot(spots, 0.9, 0, { visited, current:0, shownAt:0, now:VISTA_HOLD_MS }), 1);
});
test('驻足点：只在可弹点里挑（弹过的近点不挡远点）；同分取下标小（回填前立峰/题名石重合）', () => {
  const spots = [{ x:0, z:0, r:3.5, name:'题名石' }, { x:0, z:0, r:3.5, name:'立峰' }, { x:2.5, z:0, r:3.5, name:'c' }];
  assert.equal(pickVistaSpot(spots, 0.5, 0, {}), 0);
  assert.equal(pickVistaSpot(spots, 0.5, 0, { visited: new Set([0]) }), 1);
  assert.equal(pickVistaSpot(spots, 0.5, 0, { visited: new Set([0, 1]) }), 2);
  const cd = new Map([['立峰', 10]]);
  assert.equal(pickVistaSpot(spots, 0.5, 0, { visited: new Set([0]), cooldown: cd, now: 5 }), 2);   // 冷却中跳过
  assert.equal(pickVistaSpot(spots, 9, 9, {}), -1);
  assert.equal(pickVistaSpot([], 0, 0, {}), -1);
});
test('驻足点：按 距离/半径 归一化 —— 小半径的点要更靠近才赢', () => {
  const spots = [{ x:0, z:0, r:2, name:'small' }, { x:3, z:0, r:4, name:'big' }];
  assert.equal(pickVistaSpot(spots, 1.2, 0, {}), 1);      // 1.2/2=0.6 vs 1.8/4=0.45
  assert.equal(pickVistaSpot(spots, 0.5, 0, {}), 0);      // 0.25 vs 0.625
});

test('触屏转头灵敏度：短边 ≥760 不变（桌面/平板），390 手机约 ×1.95，横竖屏同手感，封顶 ×2.2', () => {
  assert.equal(touchLookGain(1920, 1080), TOUCH_LOOK_BASE);
  assert.equal(touchLookGain(1024, 768), TOUCH_LOOK_BASE);
  assert.equal(touchLookGain(760, 1000), TOUCH_LOOK_BASE);
  const p = touchLookGain(390, 844), l = touchLookGain(844, 390);
  assert.equal(p, l);
  assert.ok(Math.abs(p / TOUCH_LOOK_BASE - 760 / 390) < 1e-9);
  assert.ok(214 * p > 1.6 && 214 * p < 2.0, `半屏一划 ${214 * p} rad`);
  assert.equal(touchLookGain(300, 600), TOUCH_LOOK_BASE * 2.2);
  assert.equal(touchLookGain(0, 0), TOUCH_LOOK_BASE);            // 取不到尺寸 ⇒ 旧值
  assert.equal(touchLookGain(undefined, NaN), TOUCH_LOOK_BASE);
});

test('步行提示：首次出、记过不出、门禁常驻；真走起来（≥40 步且 ≥4s）才记住，干站 15s 只收不记', () => {
  assert.equal(walkHintMode(null, false), 'first');
  assert.equal(walkHintMode('0', false), 'first');
  assert.equal(walkHintMode('1', false), 'none');
  assert.equal(walkHintMode('1', true), 'sticky');
  assert.equal(walkHintVerdict(1000, 400), null, '刚进来走得再快也至少读 4 秒');
  assert.equal(walkHintVerdict(WALK_HINT.minMs, WALK_HINT.steps), 'learned');
  assert.equal(walkHintVerdict(10000, 5), null, '只挪了一点：继续显示');
  assert.equal(walkHintVerdict(WALK_HINT.maxMs, 0), 'timeout');
  assert.equal(walkHintVerdict(WALK_HINT.maxMs, 99), 'learned', '超时那刻已走够 ⇒ 仍算学会');
});

test('快捷键速查浮层触发键：只认 ?（H 归「细雨」天气），带修饰键或焦点在输入框内跳过', () => {
  assert.equal(isHelpToggleKey({ key: '?' }), true);
  assert.equal(isHelpToggleKey({ key: 'h' }), false, 'H 是细雨天气键，不能再抢');
  assert.equal(isHelpToggleKey({ key: 'H' }), false);
  assert.equal(isHelpToggleKey({ key: '/' }), false);
  assert.equal(isHelpToggleKey({ key: '?', ctrlKey: true }), false);
  assert.equal(isHelpToggleKey({ key: '?', metaKey: true }), false);
  assert.equal(isHelpToggleKey({ key: '?', altKey: true }), false);
  assert.equal(isHelpToggleKey({ key: '?', target: { tagName: 'INPUT' } }), false);
  assert.equal(isHelpToggleKey({ key: '?', target: { tagName: 'textarea' } }), false);
  assert.equal(isHelpToggleKey({ key: '?', target: { isContentEditable: true, tagName: 'DIV' } }), false);
  assert.equal(isHelpToggleKey(null), false);
});

test('纯净模式触发键 U：大小写都认；修饰键 / 长按 / 输入法 / 输入框跳过', () => {
  assert.equal(isZenToggleKey({ key: 'u' }), true);
  assert.equal(isZenToggleKey({ key: 'U' }), true);
  assert.equal(isZenToggleKey({ key: 'y' }), false);
  assert.equal(isZenToggleKey({ key: 'u', ctrlKey: true }), false);
  assert.equal(isZenToggleKey({ key: 'u', repeat: true }), false);
  assert.equal(isZenToggleKey({ key: 'u', isComposing: true }), false);
  assert.equal(isZenToggleKey({ key: 'u', target: { tagName: 'INPUT' } }), false);
  assert.equal(isZenToggleKey({ key: 'u', target: { isContentEditable: true, tagName: 'DIV' } }), false);
  assert.equal(isZenToggleKey(null), false);
});

test('晨昏光尘：正午 / 夜 / 雨 / 雪 / 雾 / 关闭 ⇒ 0；金色时刻 > 0 且不超过 0.38', () => {
  assert.equal(parseMotesParam('?motes=0'), false);
  assert.equal(parseMotesParam('?a=1&motes=0#x'), false);
  for (const s of ['', '?motes=1', '?motes=00', '?xmotes=0']) assert.equal(parseMotesParam(s), true, s);
  assert.equal(sunMoteOpacity({ hour: 12.5 }), 0, '正午默认画面零光尘');
  assert.equal(sunMoteOpacity({ hour: 3 }), 0);
  assert.equal(sunMoteOpacity({ hour: 22 }), 0);
  assert.equal(sunMoteOpacity({ hour: 7.5, enabled: false }), 0);
  assert.equal(sunMoteOpacity({ hour: 7.5, starAmount: 0.4 }), 0);
  assert.equal(sunMoteOpacity({ hour: 7.5, rain: 0.2 }), 0);
  assert.equal(sunMoteOpacity({ hour: 17.4, snow: 0.2 }), 0);
  assert.equal(sunMoteOpacity({ hour: 17.4, fog: 0.012 }), 0);
  const am = sunMoteOpacity({ hour: 7.5 }), pm = sunMoteOpacity({ hour: 17.4 });
  assert.ok(am > 0.3 && am <= 0.38, 'am=' + am);
  assert.ok(pm > 0.3 && pm <= 0.38, 'pm=' + pm);
  assert.ok(sunMoteOpacity({ hour: 6.0 }) < am, '边缘比峰值淡');
  assert.ok(Math.abs(sunMoteOpacity({ hour: 31.5 }) - sunMoteOpacity({ hour: 7.5 })) < 1e-12, '小时回绕');
  assert.equal(sunMoteOpacity({ hour: NaN }), 0);
});

test('佳境六景：id 唯一、冻结、三轴全部合法（天气 × 季节互斥）、机位 id 与节庆动作取值合法', async () => {
  assert.equal(CURATED_SCENES.length, 6);
  assert.equal(new Set(CURATED_SCENES.map(s => s.id)).size, 6);
  assert.ok(Object.isFrozen(CURATED_SCENES) && CURATED_SCENES.every(s => Object.isFrozen(s)));
  const { weatherMutexReason } = await import('../src/12a-presets.js');
  const VIEWS = ['hero', 'stele', 'hall', 'pavilion', 'overview', 'koi', 'plaque', 'bridge', 'lantern', 'heroPeak',
                 'fireworks', 'plumRed', 'plumYellow', 'osmanthus', 'rainbow', 'meteor', 'stable', 'stableNear', 'flowerGarden'];
  for (const s of CURATED_SCENES){
    assert.equal(weatherMutexReason(s.weather, s.season), null, `${s.id}：${s.weather} × ${s.season} 不合法`);
    assert.ok(s.hour >= 0 && s.hour < 24, s.id + ' hour');
    assert.ok(VIEWS.includes(s.view), s.id + ' view=' + s.view);
    assert.ok(s.act === undefined || s.act === 'festival' || s.act === 'fireworks', s.id + ' act');
    assert.ok(s.label && s.desc, s.id + ' 文案');
  }
  assert.equal(findCuratedScene('autumnGold').hour, 17.15);
  assert.equal(findCuratedScene('nope'), null);
});

test('明信片闲章：印文清洗（白名单、截 4 字、防注入）', () => {
  assert.equal(sanitizeSealText('黄氏'), '黄氏');
  assert.equal(sanitizeSealText('  黄 氏\t\n'), '黄氏', '去空白');
  assert.equal(sanitizeSealText('<b>闲</b>'), 'b闲b', '尖括号 / 斜杠丢弃，只剩字母与汉字');
  assert.equal(sanitizeSealText('<img src=x onerror=alert(1)>'), 'imgs', '注入串清洗后无任何标记字符且截到 4 字');
  assert.equal(sanitizeSealText('一二三四五六'), '一二三四', '截 4 字');
  assert.equal(sanitizeSealText('Ｋｙｌｅ'), 'Kyle', '全角字母 NFKC 归一');
  assert.equal(sanitizeSealText('云根🌸！'), '云根', '表情 / 标点丢弃');
  assert.equal(sanitizeSealText('𠀀'), '𠀀', '扩展区汉字（代理对）按一个字算');
  assert.equal(sanitizeSealText(''), '');
  assert.equal(sanitizeSealText(null), '');
  assert.equal(sanitizeSealText('123 !?'), '', '清洗后为空 ⇒ 空串（调用方回落默认）');
  assert.equal(sanitizeSealText('x'.repeat(10000)), 'xxxx');
});

test('明信片闲章：朱白、存档、URL 与优先级', () => {
  assert.equal(normalizeSealStyle('ZHU'), 'zhu');
  assert.equal(normalizeSealStyle('朱文'), 'zhu');
  assert.equal(normalizeSealStyle('白'), 'bai');
  assert.equal(normalizeSealStyle('red'), null);
  assert.deepEqual(parseSealPrefs(serializeSealPrefs({ text: ' 黄氏 ', style: 'zhu' })), { text: '黄氏', style: 'zhu' });
  assert.deepEqual(parseSealPrefs('{坏'), { text: '', style: 'bai' });
  assert.deepEqual(parseSealPrefs(null), { text: '', style: 'bai' });
  assert.deepEqual(parseSealPrefs('{"t":"<script>","s":"x"}'), { text: 'scri', style: 'bai' });
  assert.deepEqual(parseSealParam('?seal=%E9%BB%84%E6%B0%8F&sealstyle=zhu'), { text: '黄氏', style: 'zhu' });
  assert.deepEqual(parseSealParam('?seal=+++'), { text: null, style: null }, '清洗后为空 ⇒ 不覆盖');
  assert.deepEqual(parseSealParam(''), { text: null, style: null });
  assert.deepEqual(resolveSeal(parseSealParam(''), parseSealPrefs(null)), { text: SEAL_DEFAULT, style: 'bai' }, '全空 ⇒ 云根白文');
  assert.deepEqual(resolveSeal(parseSealParam(''), { text: '听雨', style: 'zhu' }), { text: '听雨', style: 'zhu' });
  assert.deepEqual(resolveSeal(parseSealParam('?seal=黄氏'), { text: '听雨', style: 'zhu' }), { text: '黄氏', style: 'zhu' }, 'URL 印文覆盖存档，样式沿用存档');
  assert.deepEqual(resolveSeal(parseSealParam('?sealstyle=bai'), { text: '听雨', style: 'zhu' }), { text: '听雨', style: 'bai' });
});

test('polish22 片尾朱印：印文取 ?fw= 的汉字，缺省拙政，?demoseal=0 不钤', () => {
  assert.deepEqual(demoSealChars('?demo=1&fw=' + encodeURIComponent('国客中心')), ['国', '客', '中', '心']);
  assert.deepEqual(demoSealChars('?fw=2027'), ['拙', '政'], '纯数字不入印 ⇒ 缺省');
  assert.deepEqual(demoSealChars('?fw=AI' + encodeURIComponent('园林')), ['园', '林'], '字母滤掉');
  assert.deepEqual(demoSealChars('?fw=' + encodeURIComponent('一二三四五')), ['一', '二', '三', '四'], '至多四字');
  assert.deepEqual(demoSealChars('?fw=' + encodeURIComponent('国客') + '&demoseal=0'), []);
  assert.deepEqual(demoSealChars('?seal=0'), ['拙', '政'], '?seal= 是明信片印文，不影响片尾印');
});
test('polish22 印文排法：缺省横读，&sealorder=classic 右列起竖读', () => {
  assert.deepEqual(sealOrder(['国', '客', '中', '心'], ''), ['国', '客', '中', '心'], '横读：上 国客、下 中心');
  assert.deepEqual(sealOrder(['国', '客', '中', '心'], '?sealorder=classic'), ['中', '国', '心', '客'], '传统：右列 国客、左列 中心');
  assert.deepEqual(sealOrder(['拙', '政'], '?sealorder=classic'), ['拙', '政']);
  assert.deepEqual(sealOrder(['园'], ''), ['园']);
});
test('polish22 花信拨盘：角度与日子互逆，十二点 = 1 月 1 日、顺时针', () => {
  assert.equal(FLOWER_MONTHS.length, 12);
  assert.equal(doyOfAngle(0), 1);
  assert.equal(doyOfAngle(-1e-9), 365, '刚过十二点逆时针一丝 = 年末');
  assert.equal(doyOfAngle(Math.PI), 184, '六点 ≈ 7 月初');
  for (const d of [1, 45, 100, 191, 300, 365]) assert.ok(Math.abs(doyOfAngle(angleOfDoy(d)) - d) <= 1, '往返 ' + d);
  assert.equal(doyOfAngle(Math.PI * 2 * 3 + 0.1), doyOfAngle(0.1), '多圈取模');
});

/* ── 2026-12-16 复核：观众出字 / 片尾工作量 / 演示站开关 ── */
test('观众出字：清洗去空白、至多四字、空串 ⇒ null', () => {
  assert.equal(fwWordSanitize(' 国 客中心 '), '国客中心');
  assert.equal(fwWordSanitize('一二三四五'), '一二三四');
  assert.equal(fwWordSanitize('   '), null);
  assert.equal(fwWordSanitize(undefined), null);
  assert.equal(fwWordSanitize('AI'), 'AI');
  /* 2026-12-17：字数不截断，供 F 键输入框提示「至多 4 个字（现在 N 个）」 */
  assert.equal(fwWordCount(' 一二 三四五 '), 5);
  assert.equal(fwWordCount('远香'), 2);
  assert.equal(fwWordCount('   '), 0);
  assert.equal(fwWordCount(undefined), 0);
});
test('片尾工作量：天数按北京时间现算；?demostats=0 关', () => {
  const day = (iso) => Date.parse(iso);
  assert.match(demoStatsLine(day('2026-09-10T08:00:00+08:00'), ''), /^开工 1 天 · /);
  const s24 = demoStatsLine(day('2026-12-24T14:00:00+08:00'), '?demo=1');
  /* 2026-12-18 批四十二：srcLines 51496 → 51517（批四十一）→ 51536（批四十二首版）→ 51540（批四十二加写口后），(51536/10000).toFixed(1) = "5.2"，期望值随 DEMO_STATS 真值同步（不改判据强度） */
  /* 2026-12-25 批一百零二：commits 757、srcLines 52546（5.3 万），期望串随 DEMO_STATS 真值同步（不改判据强度） */
  assert.match(s24, /^开工 106 天 · 757 次提交 · 5\.3 万行代码 · 148 道自动化检查$/);
  assert.equal(demoStatsLine(day('2026-12-24T14:00:00+08:00'), '?demo=1&demostats=0'), '');
  /* 自检：快照数字一改，判据必须跟着红（判据量的是 DEMO_STATS 进了字符串，不是写死的样例） */
  const fake = { ...DEMO_STATS, commits: 1 };
  assert.doesNotMatch(demoStatsLine(day('2026-12-24T14:00:00+08:00'), '', fake), / 675 次提交/);
});
test('演示站开关：每个新站都能单独关，不带参数全保留', () => {
  const steps = Object.keys(DEMO_STEP_FLAGS).map(k => ({ [k]: true, id: k })).concat([{ id: 'plain' }]);
  assert.equal(demoStepFilter(steps, '?demo=1').length, steps.length);
  for (const [k, flag] of Object.entries(DEMO_STEP_FLAGS)){
    const left = demoStepFilter(steps, `?demo=1&${flag}=0`).map(s => s.id);
    assert.ok(!left.includes(k), flag + '=0 应去掉 ' + k);
    assert.equal(left.length, steps.length - 1);
  }
  assert.equal(demoStepFilter(steps, '?demo=1&demoreveal=01').length, steps.length, '=01 不是 =0');
  assert.equal(demoDriftOn('?demo=1'), true);
  assert.equal(demoDriftOn('?demo=1&demodrift=0'), false);
});
