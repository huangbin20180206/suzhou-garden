// @guards: index.html, src/main.js, src/11-loop.js, src/11i-fwask.js, src/11c-ux.js, src/12-env.js, src/16-actors.js, src/16d-actor-finish.js, src/16g-actor-swing.js, src/16h-actor-load.js, src/07b-farwater.js
// 对真实源码的小段做依赖注入；不复制被测算法，不加载 WebGL，错误分支可在毫秒内复验。
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { decodeView } from '../src/00c-ux.js';
import { THREE, OrbitControls } from '../vendor.js';
const html = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const main = fs.readFileSync(new URL('../src/main.js', import.meta.url), 'utf8');
const loop = fs.readFileSync(new URL('../src/11-loop.js', import.meta.url), 'utf8');
const warm = fs.readFileSync(new URL('../src/11n-boot-warm.js', import.meta.url), 'utf8');
/* 2026-12-18 硬化批四十三：现场「观众出字」fwAskSubmit / fwAskOpen 原样搬到 11i-fwask.js（函数体逐字节未改）——期望值不变，探针换卷读。 */
const fwask = fs.readFileSync(new URL('../src/11i-fwask.js', import.meta.url), 'utf8');
/* 2026-12-18 硬化批四十四：指针锁记账与 QOS 本体原样搬到 11j-quality.js（函数体逐字节未改）——visibilitychange 监听仍留在 11-loop；断言零改动，夹具分别取卷。 */
const qosmod = fs.readFileSync(new URL('../src/11j-quality.js', import.meta.url), 'utf8');
const ux = fs.readFileSync(new URL('../src/11c-ux.js', import.meta.url), 'utf8');
const env = fs.readFileSync(new URL('../src/12-env.js', import.meta.url), 'utf8');
/* 批一百零四：envEl click / keydown 接线搬入 12o-env-ui.js（断言不变，读源改到 12o） */
const envUi = fs.readFileSync(new URL('../src/12o-env-ui.js', import.meta.url), 'utf8');
const actors = fs.readFileSync(new URL('../src/16-actors.js', import.meta.url), 'utf8');
/* 2026-12-18 硬化批二十八：秋千导演簇（SWING_SIT 派生、swingPose）搬到 16g-actor-swing.js（函数体逐字节未改）——期望值不变，探针换卷读。 */
const actorSwing = fs.readFileSync(new URL('../src/16g-actor-swing.js', import.meta.url), 'utf8');
/* 2026-12-17 硬化：addMadamFinery 整块纯搬家到 16d-actor-finish.js（函数体未改），
   调用点 `if (def.id === 'madam') addMadamFinery(holder, bones)` 仍在 16-actors 的 loadActor 里。
   期望值不变：定义去新卷找，接线回 16-actors 找。 */
const actorFinish = fs.readFileSync(new URL('../src/16d-actor-finish.js', import.meta.url), 'utf8');
/* 2026-12-18 硬化批二十九：GLB 人物装载 loadActor（含 madam 首饰接线那一行）整块搬到 16h-actor-load.js（函数体逐字节未改）——
   期望值不变：addMadamFinery 定义仍去 16d 找，调用点改去 16h 找。 */
const actorLoad = fs.readFileSync(new URL('../src/16h-actor-load.js', import.meta.url), 'utf8');
const farwater = fs.readFileSync(new URL('../src/07b-farwater.js', import.meta.url), 'utf8');
function sourceFunction(source, name){
  const m = source.match(new RegExp('(?:export )?function ' + name + '[(][^]*?^}', 'm'));
  assert.ok(m, '应能定位真实函数：' + name);
  return m[0].replace(/^export /, '');
}
const guardTag = [...html.matchAll(new RegExp('<script>([^]*?)</script>', 'g'))].find(m => m[1].includes('window.__gardenBootFail'));
function bootFixture({ present = true, ready = false } = {}){
  assert.ok(guardTag, '需要先于 module 的独立启动兜底');
  const events = new Map(), timers = [];
  let card, retries = 0;
  const loading = { children:[{id:'ld-quick'},{className:'ld-text'}], style:{}, classList:{ remove(){} },
    replaceChildren(node){ card = node; this.children = [node]; },
    appendChild(node){ card = node; this.children.push(node); } };
  const document = {
    getElementById(id){ return id === 'loading' ? (present ? loading : null) : id === 'garden-boot-error' ? card || null : null; },
    createElement(){
      const detail = { textContent:'' }, button = { addEventListener(type, fn){ this.click = fn; } };
      return { style:{}, innerHTML:'', detail, button,
        querySelector(selector){ return selector === 'button' ? button : detail; } };
    },
  };
  const window = ready ? { __garden:{} } : {};
  const context = { window, document, location:{ reload(){ retries++; } },
    addEventListener(type, fn, capture){ events.set(type, { fn, capture }); },
    setTimeout(fn, ms){ timers.push({ fn, ms }); return timers.length; } };
  vm.runInNewContext(guardTag[1], context, { filename:'index-bootstrap.js' });
  return { window, loading, events, timers, get card(){ return card; }, get retries(){ return retries; } };
}
test('光阴阴影：连续拨日重复启用仍按四赫兹刷新，停止时补最后一张', () => {
  let flushes = 0;
  const renderer = { shadowMap: { needsUpdate: false } };
  const ctx = { renderer, flushShadowFit(){ flushes++; } };
  vm.runInNewContext('let _lapseDefer = false, _lapseAcc = 0; const LAPSE_SHADOW_ALL = false;\n' +
    sourceFunction(env, 'setShadowLapse') + '\n' + sourceFunction(env, 'lapseShadowTick'), ctx);
  for (let i = 0; i < 20; i++){
    ctx.setShadowLapse(true);
    ctx.lapseShadowTick(0.1);
  }
  assert.equal(flushes, 6, '连续开启不能把累计时间清零');
  ctx.setShadowLapse(false);
  assert.equal(flushes, 7, '停止时补齐最后一张');
  assert.equal(ctx.lapseShadowTick(1), false, '停止后不再刷新');
  ctx.setShadowLapse(false);
  assert.equal(flushes, 7, '重复停止不额外刷新');
});

test('秋千坐姿：前襟压低且衣摆够长，遮住裤腿内层', () => {
  const sit = actorSwing.match(/const SWING_SIT = Object\.assign\(\{\}, SIT, \{([^}]+)\}\)/)?.[1] || '';
  const lift = Number(sit.match(/lift: ([\d.]+)/)?.[1]);
  const skirtLen = Number(sit.match(/skirtLen: ([\d.]+)/)?.[1]);
  assert.ok(Number.isFinite(lift) && lift <= 0.45, `前襟抬起量 ${lift} 过大，会露出裤腿`);
  assert.ok(Number.isFinite(skirtLen) && skirtLen >= 0.90, `秋千衣摆长度 ${skirtLen} 不足`);
  const ctx = { HOOKS:{ swingSpec:{ x:37, z:-12.9, pivotY:2.7, boardTop:-2.2, rope:2.25, seat:[-0.3,0.3] } },
    SWING_SIT:{ drop:0.395 }, SWING_SEAT_CLEARANCE:0.09, SWING_FACE:Math.PI / 2 };
  vm.runInNewContext(sourceFunction(actorSwing, 'swingPose'), ctx);
  const hipH = 0.92, amp = 0.2;
  const a = { legDrop:hipH * (1 - Math.cos(amp)), amp, def:{ height:1.8 } };
  const q = ctx.swingPose(a, 0, 0);
  assert.ok(Number.isFinite(q.y), '坐姿位置仍由坐板与髋高计算');
});

test('主仆服饰：夫人独有头饰与胸前纹饰，女仆不挂同款首饰', () => {
  assert.match(actorFinish, /function addMadamFinery\(holder, bones\)/);
  const body = sourceFunction(actorFinish, 'addMadamFinery');
  assert.match(body, /bones\.Head/);
  assert.match(body, /bones\.Chest/);
  assert.match(body, /madamHairpin/);
  assert.match(body, /madamBrooch/);
  assert.match(actorLoad, /if \(def\.id === 'madam'.*\) addMadamFinery\(holder, bones\)/);   // 批二十九：调用点在 16h-actor-load.js 的 loadActor 里
});

/* 撑篙节律判据（2026-12-14 polish23）：量的是 07b 的真实 polePose 在一拍内采样出的
   握点高度 hand、入水比例 slide、倾角 ang ⇒ 篙梢高度 tip = hand − slide·L·cos(ang)。
   要求：有一段"由高到低"（hand 连降 ≥ 0.08、篙梢入水）和其后一段"由低到高"（hand 连升 ≥ 0.08、篙梢出水），
   且首尾相接（节律循环，不跳变）。 */
function judgePoleBeat(samples, L){
  const tip = samples.map(p => p.hand - p.slide * L * Math.cos(p.ang));
  const hs = samples.map(p => p.hand);
  const iMax = hs.indexOf(Math.max(...hs)), iMin = hs.indexOf(Math.min(...hs));
  const n = hs.length;
  const fwd = (a, b) => (b - a + n) % n;
  let downOk = true; for (let k = 0; k < fwd(iMax, iMin); k++){ const i = (iMax + k) % n, j = (i + 1) % n; if (hs[j] > hs[i] + 1e-9) downOk = false; }
  let upOk = true; for (let k = 0; k < fwd(iMin, iMax); k++){ const i = (iMin + k) % n, j = (i + 1) % n; if (hs[j] < hs[i] - 1e-9) upOk = false; }
  const drop = hs[iMax] - hs[iMin];
  const jump = Math.max(...samples.map((p, i) => { const q = samples[(i + 1) % n]; return Math.abs(q.ang - p.ang) + Math.abs(q.slide - p.slide); }));
  return { ok: downOk && upOk && drop >= 0.08 && Math.min(...tip) < 0 && Math.max(...tip) > 0 && jump < 0.1,
           downOk, upOk, drop, tipMin: Math.min(...tip), tipMax: Math.max(...tip), jump };
}
test('远河扁舟撑篙：一拍内先由高到低撑下、再由低到高收回，篙梢入水又出水，循环无跳变', () => {
  const keys = farwater.match(/const POLE_KEYS = \[[^]*?\n\];/)?.[0];
  const L = Number(farwater.match(/const POLE_L = ([\d.]+)/)?.[1]);
  assert.ok(keys && Number.isFinite(L), '应能定位 POLE_KEYS / POLE_L');
  const ctx = {};
  vm.runInNewContext(keys + '\nconst _pose = { ang: 0, slide: 0, hand: 0, lean: 0, push: 0 };\nconst ease = (x) => x * x * (3 - 2 * x);\n'
    + sourceFunction(farwater, 'polePose') + '\nthis.polePose = polePose;', ctx);
  const S = Array.from({ length: 240 }, (_, i) => ({ ...ctx.polePose(i / 240) }));
  const r = judgePoleBeat(S, L);
  assert.ok(r.ok, JSON.stringify(r));
  /* 负例：节律冻住（每帧同一姿势）⇒ 判据必须红 */
  assert.equal(judgePoleBeat(S.map(() => S[0]), L).ok, false, '冻住的篙不该判过');
  /* 负例：只举不落（篙梢始终在水上）⇒ 必红 */
  assert.equal(judgePoleBeat(S.map(p => ({ ...p, slide: 0.05 })), L).ok, false, '篙不入水不该判过');
});

test('启动兜底在唯一 module 请求前安装，且自身不依赖模块', () => {
  assert.ok(guardTag);
  assert.ok(guardTag.index < html.indexOf('<script type="module" src="./src/main.js">'));
  assert.doesNotMatch(guardTag[1], /\bimport\s/);
});
test('依赖脚本加载失败走捕获阶段并显示重试', () => {
  const f = bootFixture();
  const e = f.events.get('error');
  assert.equal(e.capture, true);
  e.fn({ target:{ tagName:'SCRIPT' } });
  assert.match(f.card.detail.textContent, /模块加载失败/);
  f.card.button.click();
  assert.equal(f.retries, 1);
});
test('依赖求值异常按字面显示，且限制错误长度', () => {
  const f = bootFixture();
  const text = '<img src=x onerror=alert(1)>' + 'x'.repeat(400);
  f.events.get('error').fn({ target:f.window, message:text });
  assert.equal(f.card.detail.textContent, text.slice(0, 300));
  assert.ok(!f.card.innerHTML.includes('<img'));
});
test('普通图片失败不会覆盖营造进度', () => {
  const f = bootFixture();
  f.events.get('error').fn({ target:{ tagName:'IMG' } });
  assert.equal(f.card, undefined);
});
test('未处理异步启动异常和空 reason 均显示错误', () => {
  for (const reason of [new Error('dependency rejected'), null]){
    const f = bootFixture();
    f.events.get('unhandledrejection').fn({ reason });
    assert.equal(f.card.detail.textContent, reason?.message || '启动任务发生异常');
  }
});
test('首级超时只在尚未就绪时触发', () => {
  const f = bootFixture();
  assert.equal(f.timers[0].ms, 15000);
  f.timers[0].fn();
  assert.match(f.card.detail.textContent, /15 秒/);
  const ready = bootFixture({ ready:true });
  ready.timers[0].fn();
  ready.events.get('error').fn({ target:ready.window, message:'later error' });
  ready.events.get('unhandledrejection').fn({ reason:new Error('later rejection') });
  assert.equal(ready.card, undefined);
});
test('二级看门狗仍能主动报告失败；缺失加载层时正常返回', () => {
  const f = bootFixture({ ready:true });
  f.window.__gardenBootFail('warmup timeout');
  assert.equal(f.card.detail.textContent, 'warmup timeout');
  const missing = bootFixture({ present:false });
  assert.doesNotThrow(() => missing.window.__gardenBootFail('early error'));
});

test('先超时再恢复时，错误卡不以内联 opacity 覆盖开园淡出样式', () => {
  const f = bootFixture();
  f.timers[0].fn();
  assert.ok(f.card);
  assert.equal(f.loading.style.opacity || '', '');
  f.window.__garden = {};
  f.timers[0].fn();
  assert.equal(f.loading.style.opacity || '', '');
});

test('慢模块超时保留基础版入口和原进度节点', () => {
  const f = bootFixture(), original = f.loading.children.slice();
  f.timers[0].fn();
  assert.ok(f.card);
  assert.ok(original.every(node => f.loading.children.includes(node)), '提示不应销毁加载控件');
});

test('重复启动错误复用同一提示卡，不叠加卡片或重试入口', () => {
  const f = bootFixture();
  f.window.__gardenBootFail('first');
  const first = f.card;
  f.window.__gardenBootFail('second');
  assert.equal(f.card, first);
  assert.equal(f.card.detail.textContent, 'second');
  assert.equal(f.loading.children.filter(node => node.id === 'garden-boot-error').length,1);
});

test('提前开园入口：用户首次操作后保持可见，直到用户选择或正式开园', () => {
  const button = { hidden:true, className:'', clicked:null,
    classList:{ add(k){button.className=k;}, remove(k){if(button.className===k)button.className='';}, contains(k){return button.className===k;} },
    addEventListener(type,fn){if(type==='click')button.clicked=fn;} };
  const loading = { classList:{ contains:()=>false } };
  const timers = [];
  const ctx = { document:{ getElementById(id){return id==='ld-quick'?button:id==='loading'?loading:null;} },
    basicEntered:()=>false, clearTimeout(id){timers.push(['clear',id]);}, setTimeout(fn,ms){timers.push(['set',ms]);return timers.length;} };
  vm.runInNewContext('const QWINDOW=2500; let quickTimer=0;\n'+sourceFunction(warm,'showQuickEntry')+'; showQuickEntry();',ctx);
  assert.equal(button.hidden,false);
  assert.equal(button.classList.contains('show'),true);
  assert.deepEqual(timers,[], '可选入口不应在用户思考或瞄准时自行消失');
  assert.equal(typeof button.clicked,'function');
});

test('观众出字：先写入有效字形，再跳幕；演示外复用「烟花」一键开，已在放不重复切', () => {
  const calls = [];
  let fwOn = false;
  const ctx = {
    fwWordSanitize: raw => typeof raw === 'string' ? (raw.trim() || null) : null,
    fwWordCount: raw => typeof raw === 'string' ? [...raw].filter(c => c.trim()).length : 0,
    setFireworksWord: word => { calls.push(['write', word]); return word === '梅花' ? word : null; },
    setFireworksForce: value => calls.push(['force', value]),
    fireworksState: () => ({ on: fwOn }),
    toggleFireworksScene: () => calls.push(['scene']),
    DEMO: { on:false },
    HOOKS: { demoJumpFinale: () => calls.push(['finale']), feedback: () => calls.push(['feedback']) },
  };
  vm.runInNewContext(sourceFunction(fwask, 'fwAskSubmit') + '\nthis.submit = fwAskSubmit;', ctx);
  assert.equal(ctx.submit('   '), null);
  assert.deepEqual(calls, [], '空词不能有舞台/烟花副作用');
  assert.equal(ctx.submit('一二三四五'), null);
  assert.deepEqual(calls, [], '超过 4 字不静默截断、也不写字形');
  assert.equal(ctx.submit('无效'), null);
  assert.deepEqual(calls, [['write', '无效']], '字形未写入时不能跳幕或点火');
  calls.length = 0;
  assert.equal(ctx.submit('梅花'), '梅花');
  assert.deepEqual(calls, [['write', '梅花'], ['finale'], ['scene'], ['feedback']],
    '演示外白天：走「烟花」一键开（补夜/补晴/机位），不再裸设 force（会被白天否决 = 假成功）');
  assert.ok(!calls.some(c => c[0] === 'force'), '演示外不得直接 setFireworksForce');
  calls.length = 0;
  fwOn = true;
  assert.equal(ctx.submit('梅花'), '梅花');
  assert.deepEqual(calls, [['write', '梅花'], ['finale'], ['feedback']], '已经在放：不再 toggle（toggle 会把烟花关掉）');
  calls.length = 0;
  fwOn = false; ctx.DEMO.on = true;
  assert.equal(ctx.submit('梅花'), '梅花');
  assert.deepEqual(calls, [['write', '梅花'], ['finale'], ['feedback']], '演示已接管烟花时不碰场景开关');
});

test('烟花火星预算：可交互会话一律够描汉字，探针下缺省数字仍 190（像素门画面不变）', () => {
  const sky = fs.readFileSync(new URL('../src/12b-sky.js', import.meta.url), 'utf8');
  const ctx = {};
  vm.runInNewContext(sourceFunction(sky, 'fwSparkBudget') + '\nthis.f = fwSparkBudget;', ctx);
  assert.equal(ctx.f('2027', false, false), 560, '真人会话默认数字也要备 560：F 键随时可能改成汉字');
  assert.equal(ctx.f('2027', false, true), 190, '探针 + 缺省数字：保持 190，像素基线不动');
  assert.equal(ctx.f('2027', true, true), 560, '演示模式一律 560');
  assert.equal(ctx.f('远香', false, true), 560, '汉字一律 560');
  assert.match(sky, /const FW_SPARKS = fwSparkBudget\(FW_WORD, FW_DEMO, PROBE_DRIVEN\)/, 'FW_SPARKS 必须走这条判定');
});

test('看灯笼复用人工导览入口，无调试对象也能接管', () => {
  const m = main.match(/document\.getElementById\('see-lantern'\)\?\.addEventListener\('click', \(\) => \{[^]*?^\}\);/m);
  assert.ok(m, '产品按钮应在 main 中接线');
  let click;
  let visits = 0;
  const context = { document:{
    getElementById(){ return { addEventListener(type, fn){ click = fn; } }; },
    querySelector(selector){ assert.equal(selector, '#env [data-view="lantern"]'); return { click(){ visits++; } }; },
  } };
  vm.runInNewContext(m[0], context);
  click(); click();
  assert.equal(visits, 2);
  context.document.querySelector = () => null;
  assert.doesNotThrow(click);
});

for (const qos of [1, 0.94, 0.72]){
  test('resize 重算倍率并同步 renderer/composer，保留 QOS 倍率 ' + qos, () => {
    const calls = [];
    let ratio = 1;
    const s = { innerWidth:3840, innerHeight:2160,
      camera:{ aspect:0, updateProjectionMatrix(){ calls.push('projection'); } },
      AA:{ setStep(step){ assert.equal(step, 0); ratio = Math.sqrt(1920 * 1080 * 1.1 / (s.innerWidth * s.innerHeight)) * qos; } },
      renderer:{ setSize(w,h){ calls.push(['renderer', w, h, ratio]); } },
      composer:{ setSize(w,h){ calls.push(['composer', w, h, ratio]); } },
    };
    vm.runInNewContext(sourceFunction(loop, 'onResize') + '; onResize();', s);
    assert.equal(s.camera.aspect, 3840 / 2160);
    assert.equal(calls[0], 'projection');
    assert.ok(Math.abs(calls[1][3] - 0.5244044240850758 * qos) < 1e-10);
    assert.deepEqual(calls[1].slice(1), calls[2].slice(1));
    s.innerWidth = 640; s.innerHeight = 480;
    vm.runInNewContext('onResize();', s);
    assert.equal(calls[4][1], 640);
    assert.ok(calls[4][3] > calls[1][3]);
  });
}

function shareFixture(){
  const calls = [];
  let cam = [0, 4, 18], target = [0, 3, -12];
  const s = { decodeView, VIEW_OPTS:{ seasons:['spring','autumn','winter'], weathers:['clear','mist'] },
    ENV:{ hour:12.5, season:'spring', weather:'clear' }, REEL:{ on:true },
    toggleReel(){ s.REEL.on = !s.REEL.on; calls.push('reel-stop'); },
    stopSeasonDemo(){ calls.push('season-stop'); }, introCancel(){ calls.push('intro-stop'); },
    tourStop(){ calls.push('tour-stop'); }, cancelCamFly(){ calls.push('fly-stop'); },
    applyState(next){ calls.push('apply'); Object.assign(s.ENV, next); }, settleEnv(){ calls.push('settle'); },
    HOOKS:{ walkExit(){ calls.push('walk-exit'); } }, CAM_MIN_DIST:1.6,
    CAM_MIN_POLAR:Math.PI*0.055, CAM_MAX_POLAR:Math.PI*0.492,
    camera:{ position:{ fromArray(v){ cam = v; }, distanceTo(){ return Math.hypot(...cam.map((v,i) => v - target[i])); } } },
    controls:{ target:{ fromArray(v){ target = v; } }, update(){ calls.push('camera-update'); } },
    console:{ warn(){ calls.push('warning'); } },
  };
  vm.runInNewContext(sourceFunction(ux, 'applySharedView'), s);
  return { s, calls };
}
test('环境分享也先停全部旧自动模式，再应用目标状态', () => {
  const { s, calls } = shareFixture();
  assert.equal(s.applySharedView('#v=1&s=autumn&w=mist&h=17.25'), true);
  assert.equal(s.REEL.on, false);
  assert.equal(s.ENV.hour, 17.25);
  assert.equal(s.ENV.season, 'autumn');
  assert.deepEqual(calls, ['reel-stop','season-stop','intro-stop','tour-stop','fly-stop','apply','settle']);
});
test('机位分享在停止旧导演后退步行并落位', () => {
  const { s, calls } = shareFixture();
  assert.equal(s.applySharedView('#v=1&c=12,4,18&t=0,3,-12'), true);
  assert.ok(calls.indexOf('season-stop') < calls.indexOf('camera-update'));
  assert.ok(calls.includes('walk-exit'));
  assert.ok(s.controls.minDistance > 0);
});
test('坏分享链接不改变已有模式和环境', () => {
  const { s, calls } = shareFixture();
  for (const hash of ['#invalid', '#v=2&h=6', '#v=1&h=25']) assert.equal(s.applySharedView(hash), false);
  assert.equal(s.REEL.on, true);
  assert.equal(s.ENV.hour, 12.5);
  assert.deepEqual(calls, []);
});
test('流转原已关闭时不会被分享反向开启；恢复异常按失败返回', () => {
  const { s, calls } = shareFixture();
  s.REEL.on = false;
  s.applyState = () => { throw new Error('fixture failure'); };
  assert.equal(s.applySharedView('#v=1&h=6.5'), false);
  assert.equal(s.REEL.on, false);
  assert.ok(!calls.includes('reel-stop'));
  assert.ok(calls.includes('warning'));
});

function realShareFixture(){
  const camera=new THREE.PerspectiveCamera(46,1,0.1,900);camera.position.set(0,1.65,26);
  const controls=new OrbitControls(camera);controls.enableDamping=true;controls.dampingFactor=0.055;controls.minDistance=1.6;controls.maxDistance=170;controls.minPolarAngle=Math.PI*0.055;controls.maxPolarAngle=Math.PI*0.492;controls.target.set(0,3.5,-1);controls.update();
  const s={decodeView,VIEW_OPTS:{seasons:['spring','autumn','winter'],weathers:['clear','mist']},ENV:{hour:12.5,season:'spring',weather:'clear'},REEL:{on:false},toggleReel(){},stopSeasonDemo(){},introCancel(){},tourStop(){},cancelCamFly(){},applyState(){},settleEnv(){},HOOKS:{walkExit(){}},CAM_MIN_DIST:1.6,CAM_MIN_POLAR:Math.PI*0.055,CAM_MAX_POLAR:Math.PI*0.492,camera,controls,console:{warn(){}}};
  vm.runInNewContext(sourceFunction(ux,'applySharedView'),s);return {s,camera,controls};
}
function closeVec(actual,expected,tolerance=0.02){return actual.distanceTo(new THREE.Vector3(...expected))<=tolerance;}
test('真实 OrbitControls 往返恢复水平、仰视、俯视分享机位并保持 120 帧',()=>{
  for(const [label,hash] of [['水平','#v=1&c=0,1.65,26&t=0,1.65,24'],['仰视','#v=1&c=0,1.65,26&t=0,3.09,24.61'],['俯视','#v=1&c=0,1.65,26&t=0,0.30,24']]){
    const {s,camera,controls}=realShareFixture();assert.equal(s.applySharedView(hash),true,label);const v=decodeView(hash);assert.ok(closeVec(camera.position,v.cam),label+' position');
    const wanted=new THREE.Vector3(...v.tgt).sub(new THREE.Vector3(...v.cam)).normalize();assert.ok(camera.getWorldDirection(new THREE.Vector3()).angleTo(wanted)<Math.PI/360,label+' orientation');
    for(let i=0;i<120;i++)controls.update();assert.ok(closeVec(camera.position,v.cam),label+' stable position');assert.ok(closeVec(controls.target,v.tgt),label+' stable target');
  }
});
test('真实 OrbitControls 分享接管清除旧手势惯性',()=>{
  const {s,camera,controls}=realShareFixture();for(let i=0;i<5;i++)controls.rotateLeft(0.45);const hash='#v=1&c=12,4,18&t=0,3,-12',v=decodeView(hash);assert.equal(s.applySharedView(hash),true);
  assert.ok(closeVec(camera.position,v.cam),'接管当下机位精确落位');assert.ok(closeVec(controls.target,v.tgt),'接管当下注视点精确落位');for(let i=0;i<120;i++)controls.update();
  assert.ok(closeVec(camera.position,v.cam),'120 帧后旧旋转惯性已清');assert.ok(closeVec(controls.target,v.tgt),'120 帧后旧平移惯性已清');
});
function qosPointerFixture(){
  const globalEvents=new Map(),docEvents=new Map(),canvasEvents=new Map();
  const context={renderer:{domElement:{addEventListener(type,fn){canvasEvents.set(type,fn);}}},addEventListener(type,fn){globalEvents.set(type,fn);},document:{hidden:false,addEventListener(type,fn){docEvents.set(type,fn);}},LIFECYCLE:{on:true}};
  /* 2026-11-29（polish4）：11-loop 前面多了水面点按的 visibilitychange 监听，这里按 pageHidden 那条定位；LIFECYCLE 供 pagehide 兜底 */
  /* 批四十四：指针锁记账（_pointerIds … 到 `const QOS =` 之前）在 11j-quality.js；隐藏页监听（读 _releasePointerLock）仍在 11-loop.js。 */
  const start=qosmod.indexOf('const _pointerIds = new Set();'),end=qosmod.indexOf('const QOS =',start),visStart=loop.indexOf("document.addEventListener('visibilitychange', () => {\n  pageHidden"),visEnd=loop.indexOf('});',visStart)+3;
  assert.ok(start>=0&&end>start&&visStart>=0&&visEnd>visStart,'定位实际指针锁存与隐藏页监听');
  /* 批四十四：搬到 11j 后 finishRefreshProbe / _releasePointerLock 带 export 前缀；vm 脚本片段不认 export，只剥这两处前缀（函数体逐字节不动）。 */
  const moved=qosmod.slice(start,end);
  const stripped=moved.replace(/^export (function finishRefreshProbe\b|const _releasePointerLock\b)/gm,'$1');
  assert.ok(stripped!==moved&&!stripped.includes('export '),'只剥新模块导出前缀');
  const source=stripped+'\nlet pageHidden=false;\n'+loop.slice(visStart,visEnd)+'\nglobalThis.peek=()=>_pointerDown;';vm.runInNewContext(source,context);
  return {context,globalEvents,docEvents,canvasEvents,isDown:()=>context.peek()};
}
test('QOS 隐藏页释放未结束的指针锁，无需 blur/up/cancel',()=>{
  const f=qosPointerFixture();f.canvasEvents.get('pointerdown')({pointerId:1});assert.equal(f.isDown(),true);f.context.document.hidden=true;f.docEvents.get('visibilitychange')();assert.equal(f.isDown(),false);
  f.context.document.hidden=false;f.docEvents.get('visibilitychange')();assert.equal(f.isDown(),false,'恢复后允许重新采样画质');
});
test('QOS pagehide 释放指针锁（polish4 生命周期兜底）',()=>{
  const f=qosPointerFixture();f.canvasEvents.get('pointerdown')({pointerId:1});assert.equal(f.isDown(),true);f.globalEvents.get('pagehide')();assert.equal(f.isDown(),false);
});
test('QOS 多指操作只在最后一根指针结束后解锁',()=>{
  const f=qosPointerFixture();f.canvasEvents.get('pointerdown')({pointerId:1});f.canvasEvents.get('pointerdown')({pointerId:2});f.globalEvents.get('pointerup')({pointerId:1});assert.equal(f.isDown(),true);f.globalEvents.get('pointerup')({pointerId:2});assert.equal(f.isDown(),false);
});
test('人工导览先取消开场镜头，再启动目标飞行', () => {
  const start = envUi.indexOf("  if (b.dataset.view){", envUi.indexOf("envEl.addEventListener('click'"));
  const endText = 'showManualCaption(b.dataset.view); return;';
  const end = envUi.indexOf(endText, start);
  assert.ok(start >= 0 && end > start);
  const body = envUi.slice(start, end + endText.length) + ' }';
  const calls = [];
  /* 批一百零四：12o 的 click 处理改用 initEnvUi(ctx) 注入的 ctx 对象（applyState/showManualCaption/CLOSE_VIEW_AFTER_PICK/closeDrawerSoon），
     夹具补一个最小 ctx（断言与期望值不变） */
  const context = { b:{ dataset:{ view:'lantern' } },
    introCancel(){ calls.push('intro-stop'); },
    gotoViewpoint(id){ calls.push('view:' + id); }, showManualCaption(id){ calls.push('caption:' + id); },
    ctx: { CLOSE_VIEW_AFTER_PICK: false, closeDrawerSoon(){}, showManualCaption(id){ calls.push('caption:' + id); }, applyState(){} } };
  vm.runInNewContext('(function(){' + body + '})();', context);
  assert.deepEqual(calls, ['intro-stop', 'view:lantern', 'caption:lantern']);
});

test('控制面板方印使用原生按钮语义并关联受控内容', () => {
  const toggle = html.match(/<(\w+)\b[^>]*class="drawer-toggle"[^>]*>/);
  assert.ok(toggle);
  assert.equal(toggle[1], 'button', '应支持原生 Tab、Enter 与 Space');
  assert.match(toggle[0], /type="button"/);
  assert.match(toggle[0], /aria-expanded="false"/);
  const target = toggle[0].match(/aria-controls="([^"]+)"/);
  assert.ok(target);
  assert.ok(html.includes('id="' + target[1] + '"'));
});


/* 福船真实几何回归：挂在已有 runtime-edge 单元及门禁入口下，不另开孤立验证链。 */
const farGeometrySource = farwater;
function farGeometryFn(name, optional = false){
  const match = farGeometrySource.match(new RegExp('(?:export )?function ' + name + '[(][^]*?^}', 'm'));
  if (!match && optional) return '';
  assert.ok(match, '应能定位真实函数：' + name);
  return match[0].replace(/^export /, '');
}
function buildFarGeometry({ sail = true, v2 = true } = {}){
  const roofs = [], canopies = [];
  const T = { ...THREE,
    BoxGeometry: class extends THREE.BoxGeometry {
      constructor(...args){ super(...args); if (args[0] === 0.13 && args[1] === 0.010) roofs.push(this); }
    },
    CylinderGeometry: class extends THREE.CylinderGeometry {
      constructor(...args){ super(...args); if (args[0] === 0.07 && args[2] === 0.15) canopies.push(this); }
    },
  };
  const ctx = { THREE: T, SAIL_ON: sail, JUNK_V2: v2, POLE_ON: false };
  vm.runInNewContext(farGeometryFn('mergePos') + '\n' + farGeometryFn('sailGeometry', true) + '\n' + farGeometryFn('junkV2Parts') + '\n' + farGeometryFn('boatGeo') + '\nthis.parts = boatGeo("junk");', ctx);
  return { parts: ctx.parts, roofs, canopies };
}

test('福船艉楼：屋脊高于两侧檐口，不能拼成凹槽', () => {
  const { roofs } = buildFarGeometry();
  assert.equal(roofs.length, 2);
  for (const g of roofs){
    const p = g.attributes.position, ridge = [], eaves = [];
    for (let i = 0; i < p.count; i++){
      if (Math.abs(p.getX(i)) < 0.015) ridge.push(p.getY(i));
      if (Math.abs(p.getX(i)) > 0.10) eaves.push(p.getY(i));
    }
    assert.ok(ridge.length && eaves.length);
    assert.ok(Math.min(...ridge) > Math.max(...eaves), '屋脊应整体高于檐口');
  }
});

test('福船篷舱：半圆顶左右对称，全部位于甲板之上', () => {
  const { canopies } = buildFarGeometry();
  assert.equal(canopies.length, 1);
  const g = canopies[0]; g.computeBoundingBox();
  const b = g.boundingBox;
  assert.ok(Math.abs(b.min.x + b.max.x) < 1e-6, '篷舱应关于船体中线对称');
  assert.ok(b.min.y >= 0.125 - 1e-6, '半圆底边应落在甲板，不能向下开口');
  assert.ok(b.max.y > 0.15, '拱顶应高于底边');
  assert.ok(Math.abs((b.max.z - b.min.z) - 0.15) < 1e-6, '篷舱长轴应沿船长');
});

function farGeometryEdgeDistance(p, a, b){
  const dx = b[0] - a[0], dy = b[1] - a[1];
  const t = Math.max(0, Math.min(1, ((p.x - a[0]) * dx + (p.y - a[1]) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(p.x - a[0] - t * dx, p.y - a[1] - t * dy);
}
for (const v2 of [true, false]){
  test(`鼓帆 ${v2 ? '福船' : '旧船型'}：帆缘固定、内部有能鼓起的顶点`, () => {
    const { parts } = buildFarGeometry({ v2 });
    const g = parts.find(p => p.rig === 'sail').g;
    const local = g.clone().translate(0, v2 ? -0.24 : -0.17, -0.06).rotateX(0.06).rotateY(-Math.PI / 2);
    const outline = v2 ? [[-0.15, 0], [0, 0], [0.17, 0], [0.215, 0.32], [0.20, 0.66], [0.02, 0.62], [-0.16, 0.55]]
      : [[-0.17, 0], [0, 0], [0.17, 0], [0.13, 0.62], [-0.01, 0.59], [-0.15, 0.56]];
    const weights = g.userData.belly;
    assert.ok(weights && weights.length === local.attributes.position.count);
    let boundary = 0, interior = 0;
    for (let i = 0; i < weights.length; i++){
      const p = new THREE.Vector3().fromBufferAttribute(local.attributes.position, i);
      const d = Math.min(...outline.map((a, j) => farGeometryEdgeDistance(p, a, outline[(j + 1) % outline.length])));
      if (d < 1e-6){ boundary++; assert.ok(Math.abs(weights[i]) < 1e-6, '固定帆缘不能随鼓帆移动'); }
      else if (weights[i] > 0.25) interior++;
    }
    assert.ok(boundary > 0 && interior > 0, '应有固定轮廓和独立帆腹');
  });
}

test('福船帆骨：深色横撑嵌在同一帆面上，随帆腹一起形变且不增加网格', () => {
  const { parts } = buildFarGeometry();
  assert.equal(parts.length, 3, '按材质合并后仍为三个网格');
  const g = parts.find(p => p.rig === 'sail').g;
  const colors = g.attributes.color, weights = g.userData.belly;
  assert.ok(colors, '横撑应成为帆面深色带，避免静态横撑穿过动态帆布');
  let movingRib = 0, fixedRib = 0;
  for (let i = 0; i < colors.count; i++){
    if (colors.getX(i) < 0.5){
      if (weights[i] > 0.1) movingRib++;
      if (weights[i] < 1e-6) fixedRib++;
    }
  }
  assert.ok(movingRib > 0 && fixedRib > 0, '横撑中央随帆鼓起，端部仍固定');
  const staticSails = parts.find(p => p.k === 1 && !p.rig).g;
  assert.ok(staticSails.attributes.color, '合并头帆/尾帆时不能丢掉横撑颜色');
  assert.ok(Array.from(staticSails.attributes.color.array).some(v => v < 0.5));
});

test('关闭鼓帆仍保留福船帆骨且帆面不参与动画', () => {
  const { parts } = buildFarGeometry({ sail: false });
  const g = parts.find(p => p.rig === 'sail').g;
  assert.equal(g.userData.belly, undefined);
  assert.ok(g.attributes.color, '关闭动画不应去掉帆骨');
});

test('浪痕与渔火倒影：四种船长、连续起伏中始终贴在河面', () => {
  const riverY = 2.9;
  const boats = [9, 6, 3.2, 2.8].map((len, i) => {
    const obj = new THREE.Group(); obj.scale.setScalar(len);
    const wake = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial());
    wake.position.y = 0.012;
    const glow = new THREE.Sprite(new THREE.SpriteMaterial());
    const refl = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial());
    refl.position.y = 0.014;
    obj.add(wake, glow, refl);
    const mat = new THREE.MeshBasicMaterial(); mat.userData.base = mat.color.clone();
    return { obj, def: { len, v: i % 2 ? -0.3 : 0.95 }, u: 0.3 + i * 0.1, mats: [mat], wake, lamp: { glow, refl }, ph: i };
  });
  const ctx = { FARWATER_ON: true, RIVER_Y: riverY, _boats: boats, _len: 100,
    _fwU: { t: { value: 0 }, amb: { value: 1 } },
    MAT: { distantNear: { color: new THREE.Color(0.2, 0.2, 0.2), userData: { baseColor: new THREE.Color(1, 1, 1) } } },
    _curve: { getPointAt(u, p){ p.set(u * 100, riverY, 0); }, getTangentAt(u, p){ p.set(1, 0, 0); } },
    _bp: new THREE.Vector3(), _bt: new THREE.Vector3(), camera: { position: new THREE.Vector3(0, 8, 0) },
  };
  vm.runInNewContext(farGeometryFn('tickFarWater') + '\nthis.tick = tickFarWater;', ctx);
  for (let i = 0; i < 30; i++){
    ctx.tick(0.1);
    for (const b of boats){
      b.obj.updateMatrixWorld(true);
      for (const effect of [b.wake, b.lamp.refl]){
        const y = effect.getWorldPosition(new THREE.Vector3()).y;
        assert.ok(Math.abs(y - riverY - 0.012) < 1e-6, `${b.def.len}m 船的水面效果不能继承船体升沉：${y}`);
      }
    }
  }
});
