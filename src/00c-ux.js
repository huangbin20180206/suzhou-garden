// 00c-ux：交互体验批次（2026-11-24 · 第 4 批）的**纯函数内核** + 动效偏好单例 MOTION。
//
// ── 为什么单独成一个零依赖模块 ─────────────────────────────────────────────
//   本批要改的判定（摇杆死区 / 驻足卡冷却与手势 / 省电降档判据 / 减弱动效 / 音量持久化 /
//   分享链接编解码）散落在 11a-walk、11b-vista、08d-tour、12b-sky、11-loop 五处。
//   那几个模块都 import 了 vendor.js 或 DOM（node 下一 import 就炸，见 unit-pure.mjs 头注释），
//   判定逻辑要能在纯 node 里单测，只能抽到一个**不 import 任何东西**的模块里。
//   ⇒ 本文件：没有 import、模块期不碰 DOM（MOTION 的探测全部 typeof 兜底），
//     node 直接 import 即可测（probe/ux-pure-unit.mjs）。
//   ⇒ 低层模块（08d / 12b / 11a）import 本模块不会新增环：它没有任何出边。
//
// ⚠️ 铁律 1（全局随机流守恒，见 layout-fingerprint.mjs 头注释）：本文件不调 Math.random、
//    不 new 任何 Three 对象 —— 模块期只做几次字符串 / matchMedia 读取。

/* ══ 1. 减弱动效（prefers-reduced-motion）════════════════════════════════════
   口径：系统设置「减弱动态效果」⇒ 关镜头晃动（步行头部起伏 / 横滚，1a38d48 那批）、
   压闪电闪屏、自动运镜改成直切。`?motion=1` 强制**开**动效（给想看完整效果的人和门禁），
   `?motion=0` 强制**关**（不改系统设置也能预览减弱效果）。
   ⚠️ 只认 `motion=0|1` 两个值，其它值等于没写 —— 与 `?intro=` / `?guide=` 同一惯例。 */
export function parseMotionParam(search){
  const m = /[?&]motion=([01])(?:&|#|$)/.exec(String(search || ''));
  return m ? m[1] === '1' : null;          // true = 强制开；false = 强制减弱；null = 跟系统
}
export function resolveReducedMotion(param, mqReduce){
  if (param === true) return false;
  if (param === false) return true;
  return !!mqReduce;
}
/* 单例：各模块在**运行期**读 MOTION.reduced（不要在模块期拷成常量 —— 系统设置可以中途切，
   下面的 change 监听会改写它）。 */
export const MOTION = (() => {
  const st = { reduced:false, source:'default' };
  let param = null;
  try { param = parseMotionParam(typeof location !== 'undefined' ? location.search : ''); } catch { /* 无 location */ }
  let mq = null;
  try { mq = typeof matchMedia === 'function' ? matchMedia('(prefers-reduced-motion: reduce)') : null; } catch { mq = null; }
  st.reduced = resolveReducedMotion(param, mq && mq.matches);
  st.source = param !== null ? 'url' : (mq ? 'media' : 'default');
  if (mq && param === null){
    try { mq.addEventListener('change', (e) => { st.reduced = !!e.matches; }); } catch { /* 老浏览器没有 addEventListener */ }
  }
  return st;
})();
/* 自动运镜（巡游 / 四季演示）在减弱动效下**直切**：前庭敏感的人最难受的是"非自己发起的、
   持续一两秒的大位移"。直切是 WCAG 2.3.3 推荐的做法；用户自己点机位（manual）仍然飞 ——
   那是他自己发起的动作，飞行本身在告诉他"镜头去了哪"。 */
export const REDUCED_FLY_DUR = 0.05;
const AUTO_FLY_OWNERS = new Set(['tour', 'season-demo']);
export function autoFlyDur(dur, owner, reduced){
  if (reduced && AUTO_FLY_OWNERS.has(owner)) return REDUCED_FLY_DUR;
  return dur;
}
/* 闪电照亮全场的倍率：减弱动效下只留 25%（闪电本身的电光仍画，整屏泛白压下去 ——
   整屏高频明暗跳变是光敏 / 前庭不适的主要来源）。 */
export const LIGHTNING_REDUCED_GAIN = 0.25;
export function lightningFlashGain(reduced){ return reduced ? LIGHTNING_REDUCED_GAIN : 1; }

/* Q-01：天象灯光与曝光统一仲裁器（闪电 × 烟花共享同一套 sun/amb/hemi/exposure 乘子，取活跃峰值）。
   放在零依赖纯模块 00c-ux，供 12b-sky 运行时使用及纯 node 单测直接导入。 */
export function combineSkyLightBoost(lnF, fwF){
  const ln = Math.max(0, Number(lnF) || 0);
  const fw = Math.max(0, Number(fwF) || 0);
  const lnOn = ln > 0, fwOn = fw > 0.0001;
  return {
    active: lnOn || fwOn,
    sunMul: Math.max(lnOn ? 1 + ln * 12 : 1, fwOn ? 1 + fw * 1.2 : 1),
    ambMul: Math.max(lnOn ? 1 + ln * 6 : 1, fwOn ? 1 + fw * 2.6 : 1),
    hemiMul: Math.max(lnOn ? 1 + ln * 5 : 1, fwOn ? 1 + fw * 4.5 : 1),
    expMul: Math.max(lnOn ? 1 + ln * 0.5 : 1, fwOn ? 1 + fw * 0.18 : 1),
  };
}

/* ══ 2. 省电降档判据 ═══════════════════════════════════════════════════════
   电量 < 20% 且**未充电**才降。level 非数 / 越界一律当"不知道"⇒ 不降（宁可不动也别误降）。 */
export const BATTERY_LOW = 0.2;
export function batteryShouldDowngrade(b, threshold = BATTERY_LOW){
  if (!b || typeof b !== 'object') return false;
  const lv = b.level;
  if (typeof lv !== 'number' || !Number.isFinite(lv) || lv < 0 || lv > 1) return false;
  return b.charging === false && lv < threshold;
}

/* ══ 3. 音景偏好（音量 + 开关）持久化 ═════════════════════════════════════
   存 localStorage 'garden.sound.v1' = '{"v":0..100,"on":bool}'。坏值 / 旧格式 ⇒ 默认（满音量、关）。
   ⚠️ "开"只能在用户第一次手势时兑现（浏览器自动播放策略：AudioContext 要手势才 resume），
      所以这里只负责"记得"，兑现时机由 11-loop 的接线决定。 */
export const SOUND_PREF_KEY = 'garden.sound.v1';
export function parseSoundPrefs(str){
  const def = { vol:1, on:false };
  if (typeof str !== 'string' || !str) return def;
  let o;
  try { o = JSON.parse(str); } catch { return def; }
  if (!o || typeof o !== 'object') return def;
  const v = Number(o.v);
  return {
    vol: Number.isFinite(v) ? Math.max(0, Math.min(100, Math.round(v))) / 100 : 1,
    on: o.on === true,
  };
}
export function serializeSoundPrefs(p){
  const v = Math.max(0, Math.min(1, Number(p && p.vol)));
  return JSON.stringify({ v: Math.round((Number.isFinite(v) ? v : 1) * 100), on: !!(p && p.on) });
}

/* ══ 4. 入口可发现性：首访"小红点"的已看过记账 ════════════════════════════
   键集合固定（未知键丢弃，防 localStorage 被写脏后无限长）。 */
export const SEEN_KEY = 'garden.seen.v1';
export const SEEN_ENTRIES = ['drawer', 'hour', 'weather', 'walk', 'shot', 'sound'];
export function parseSeen(str){
  const s = new Set();
  if (typeof str !== 'string' || !str) return s;
  let a;
  try { a = JSON.parse(str); } catch { return s; }
  if (Array.isArray(a)) for (const k of a) if (SEEN_ENTRIES.includes(k)) s.add(k);
  return s;
}
export function serializeSeen(set){ return JSON.stringify(SEEN_ENTRIES.filter(k => set.has(k))); }

/* ══ 5. 驻足卡：冷却 + 手机关闭手势 ═══════════════════════════════════════
   关掉（✕ / Esc / 下滑 / 点卡外）的那一条，VISTA_COOLDOWN_MS 内即使重开步行也不再弹：
   用户刚明确说了"不要"，2 分钟内同一句话再塞给他就是骚扰。
   走开自动收的不算"关掉"⇒ 不进冷却（那条由"每轮步行只弹一次"管）。 */
export const VISTA_COOLDOWN_MS = 120000;
export function vistaMayShow(name, { visited, idx, cooldown, now }){
  if (visited && visited.has(idx)) return false;
  const until = cooldown && cooldown.get(name);
  return !(Number.isFinite(until) && now < until);
}
/* 步行操作提示：首次进入才出、学会就收、记住（2026-11-26 · 场景打造批 · 交互可发现性）。
   旧：每次进步行都在底部常驻一条"WASD / 方向键行走 · 按住鼠标右键转头 · Esc 返回"，走多久挂多久、
   第十次进来也还在 —— 熟手嫌挡，新手又只在第一次需要它。
   新：
     · 'first'（本机没记过）：照旧出提示；**真走起来**（≥ steps 个移动步 ≈ 3m）且已显示 ≥ minMs 才收，
       收时记 localStorage（学会了）；一直没动则 maxMs 后也收，但**不记** —— 下次进来再教一次。
     · 'none'（记过）：不出。
     · 'sticky'（webdriver 门禁）：旧行为（常驻），像素门 / 布局门不因本批改变（它们本就会藏 #walk-help）。
   键名单独一条（不并进首访小红点 SEEN_ENTRIES：那张表的项目与面板按钮一一对应，见 11c）。 */
export const WALK_HINT_KEY = 'garden.walkhint.v1';
export const WALK_HINT = Object.freeze({ minMs: 4000, maxMs: 15000, steps: 40 });

/* ── polish14/15 共用常量（2026-12-09 收口）──
   以前 `?viewer=0` 的判据在 11-loop / 11c-ux / 11e-postcard / 12-env 各抄一份，极性还不一致
   （两个叫 VIEWER_ON、一个叫 VIEWER_OFF、一个叫 VIEWER_OFF_ENV）；`garden.today.v1` 也在
   11c-ux（写）与 11e-postcard（读）各写字面量。改一处漏一处就是静默不一致。
   00c-ux 零依赖，任何模块引它都不会成环 —— 所以这类跨模块字面量统一放这里。
   逃生口语义：`?viewer=0` ⇒ 退回 polish13 的量（文案 / 引导时机 / 邀请 toast / 题款 / 今日所遇全还原）。 */
export const VIEWER_ON = (() => {
  try { return new URLSearchParams(location.search).get('viewer') !== '0'; } catch { return true; }
})();
export const VIEWER_OFF = !VIEWER_ON;
/* 今日所遇：{ d: 本机日期, e: [事件…] }，只存本机，不联网。11c-ux 写、11e-postcard 读。 */
export const TODAY_KEY = 'garden.today.v1';
/* `?hint=1` 旁路（2026-12-09 · polish15）：polish14 的三处"小白引导"（M2 明信片提示 / M5 音景提示 /
   M3 到访字幕 / V4 池水邀请）都在 `PROBE_DRIVEN`（webdriver 门禁）下静默关掉，
   于是它们在 58 道门禁里零自动覆盖 —— 坏了没人知道。
   与 `?guide=1` 同一思路：给门禁（和想验证的人）一条绕过"自动化下不弹"的路。 */
export const HINT_FORCE = (() => { try { return /[?&]hint=1(?:&|#|$)/.test(location.search); } catch { return false; } })();
/* M2「停留 25s 后提示明信片」的等待时长。`?hintshoot=<ms>` 只给门禁把 25000 压到 1500 用 ——
   否则验一条 toast 要干等 25 秒，没人愿意把它放进日常门禁。 */
export const HINT_SHOT_MS = (() => {
  try {
    const v = Number(new URLSearchParams(location.search).get('hintshoot'));
    if (Number.isFinite(v) && v > 0 && v <= 60000) return v;
  } catch { /* 读不到走默认 */ }
  return 25000;
})();
export function walkHintMode(stored, probe){
  if (probe) return 'sticky';
  return stored === '1' ? 'none' : 'first';
}
/* 返回 null = 继续显示；'learned' = 收起并记住；'timeout' = 收起但不记 */
export function walkHintVerdict(ms, steps, cfg = WALK_HINT){
  if (ms >= cfg.minMs && steps >= cfg.steps) return 'learned';
  if (ms >= cfg.maxMs) return 'timeout';
  return null;
}
/* 触屏转头灵敏度（2026-11-26 · 场景打造批；HANDOFF-11-24 已知未做"触屏转向 0.0042 rad/px 偏慢"）。
   固定 rad/px 在窄屏上偏慢：390 宽竖屏右半屏（看区 ≈ 55% 宽 ≈ 214px）一整划只转 0.9rad（52°），想回头要连划三四下。
   按屏幕**短边**归一化（横竖屏同一手感）：gain = 0.0042 × clamp(760 / 短边, 1, 2.2)。
     · 短边 ≥760（平板、触屏笔记本、桌面）⇒ ×1，与旧值一字不变；
     · 390 宽手机 ⇒ ×1.95 = 0.0082 rad/px，半屏一划 ≈ 1.75rad（100°）；更窄的封顶 ×2.2。
   鼠标右键拖转头（0.003）不走这里。 */
export const TOUCH_LOOK_BASE = 0.0042, TOUCH_LOOK_REF = 760, TOUCH_LOOK_MAX = 2.2;
export function touchLookGain(w, h){
  const sh = Math.min(w > 0 ? w : Infinity, h > 0 ? h : Infinity);
  if (!Number.isFinite(sh)) return TOUCH_LOOK_BASE;
  return TOUCH_LOOK_BASE * Math.min(TOUCH_LOOK_MAX, Math.max(1, TOUCH_LOOK_REF / sh));
}
/* 驻足点选择（2026-11-26 · 场景打造批 · 复核②）。
   旧规则："全表最近的一条"在半径内且可弹才弹。匾联 (0,−8.9) 与远香堂 (0,−12) 只隔 3.1m、半径都是 3.5m
   ⇒ 匾联弹过（visited）后仍是"最近"，把远香堂挡到 z<−10.45（进门 1.6m）才轮得到。
   新规则：
     ① 只在"可弹"（未弹过、不在冷却）且各自半径内的点里挑，按 距离/半径 最小；同分取下标小的（确定性，
        SPOT_DEFS 的书写顺序即优先级 —— 立峰/题名石在回填前同一个 target 时也不会随浮点抖动换人）；
     ② 正在显示的卡，在 holdMs 内不被别的点替换（相邻两站不会一闪而过，给读完一句话的时间）；
        走出它自己的 半径+缓冲 由调用方照旧收卡。
   spots: [{x, z, r, name}]；返回要新弹的下标，-1 = 不动。 */
export const VISTA_HOLD_MS = 4000;
export function pickVistaSpot(spots, x, z, { visited, cooldown, now = 0, current = -1, shownAt = -Infinity, holdMs = VISTA_HOLD_MS } = {}){
  if (!spots || !spots.length) return -1;
  if (current >= 0 && now - shownAt < holdMs) return -1;
  let best = -1, bestS = Infinity;
  for (let i = 0; i < spots.length; i++){
    if (i === current) continue;
    const sp = spots[i];
    const dx = x - sp.x, dz = z - sp.z, d = Math.sqrt(dx * dx + dz * dz);
    if (!(d <= sp.r)) continue;
    if (!vistaMayShow(sp.name, { visited, idx:i, cooldown, now })) continue;
    const sc = d / sp.r;
    if (sc < bestS){ bestS = sc; best = i; }
  }
  return best;
}
/* 手势分类（只对触屏调用）：down/up = {x,y,t}，down.onCard = 按下点是否落在卡片矩形内。
   · 下滑：起点在卡上、竖直位移 ≥ 40px 且以竖直为主 ⇒ 'swipe'
   · 点卡外：起点不在卡上、位移 ≤ 10px、时长 ≤ 350ms ⇒ 'tap'
   拖动（摇杆走 / 右半屏转头）既不是轻点也不从卡上起 ⇒ null，走路中途不会误关。 */
export function classifyCardGesture(down, up){
  if (!down || !up) return null;
  const dx = up.x - down.x, dy = up.y - down.y, dt = up.t - down.t;
  if (down.onCard) return (dy >= 40 && dy > Math.abs(dx) * 1.2) ? 'swipe' : null;
  return (Math.hypot(dx, dy) <= 10 && dt <= 350) ? 'tap' : null;
}

/* ══ 6. 触屏摇杆：死区 + 加速曲线 ══════════════════════════════════════════
   旧实现的实据（11a-walk update()）：distance = dt·2.2/len、位移 = 输入·distance ⇒
   |速度| = |输入|·2.2/|输入| ≡ 2.2 m/s —— 摇杆**没有模拟量**，手指 1px 的抖动也是全速，
   且没有死区（按下时指尖一晃人就窜出去）。改成：
   · 径向死区 STICK_DEAD（半径 48px 的 18% ≈ 9px）
   · 死区外 (m−dead)/(1−dead) 再取 STICK_EXPO 次幂：小推慢走、推满全速，近处细调更稳
   · 合成（键盘 + 摇杆）后整体夹到模长 ≤ 1 ⇒ 键盘单键/斜向仍是 2.2 m/s，与旧手感一致 */
export const STICK_RADIUS = 48, STICK_DEAD = 0.18, STICK_EXPO = 1.6;
export function stickResponse(dxPx, dyPx, radius = STICK_RADIUS, dead = STICK_DEAD, expo = STICK_EXPO){
  const nx = dxPx / radius, ny = dyPx / radius;
  const m = Math.hypot(nx, ny);
  if (!Number.isFinite(m)) return { f:0, r:0, mag:0, kx:0, ky:0 };
  /* kx/ky：旋钮的显示位置（不过曲线，跟手指走、夹在圆内）—— 视觉跟手，速度走曲线 */
  const clamp = m > 1 ? 1 / m : 1;
  const kx = nx * clamp, ky = ny * clamp;
  if (m <= dead) return { f:0, r:0, mag:0, kx, ky };
  const mag = Math.pow((Math.min(1, m) - dead) / (1 - dead), expo);
  return { r: nx / m * mag, f: -ny / m * mag, mag, kx, ky };
}
/* out（可选，2026-11-24 · 第 5 批）：走模式每帧调一次，给复用对象就零分配；不给仍返回新对象（单测口径不变）。 */
export function combineMove(f, r, out){
  const o = out || {};
  const l = Math.hypot(f, r);
  if (!(l > 1e-9)){ o.f = 0; o.r = 0; o.mag = 0; return o; }
  if (l <= 1){ o.f = f; o.r = r; o.mag = l; return o; }
  o.f = f / l; o.r = r / l; o.mag = 1;
  return o;
}

/* ══ 6b. 移动端生命周期（2026-11-29 · polish4）════════════════════════════════
   静态审查 11a-walk / 11-loop / main 的输入代码后补的几处"按下了却收不到抬起"的兜底：
   · 手指拖出画布再抬起（setPointerCapture 失败或被浏览器拒绝时，pointerup 落在别的元素上）
     ⇒ 画布上的 pointerup 监听收不到 ⇒ 摇杆 touchF/R 冻在最后一个值，人自己一直往前走；
   · pagehide（iOS 前进后退缓存 / 切 App）在少数情况下不伴随 blur；
   · 地址栏收放只改视口高度（几十像素），旧版 resize 一律释放手指 ⇒ 走到一半摇杆被打断；
     真正需要重置的是横竖屏切换（宽高互换 / 宽度改变）或高度大变（分屏、软键盘）。
   `?lifecycle=0` 关掉以上全部新行为，回到 2026-11-28 的旧接线（只认 0；其它值等于没写）。 */
export function parseLifecycleParam(search){
  return !/[?&]lifecycle=0(?:&|#|$)/.test(String(search || ''));
}
export const LIFECYCLE = (() => {
  let on = true;
  try { on = parseLifecycleParam(typeof location !== 'undefined' ? location.search : ''); } catch { /* 无 location */ }
  return { on };
})();
/* 视口变化是否要释放正按着的手指。prev/next = { w, h }（CSS 像素）。
   · 方向翻转（横↔竖）或宽度变化超过 2px ⇒ 释放（摇杆底座是按旧坐标绝对定位的）；
   · 只有高度变、且变化不超过原高度的 heightFrac（默认 30%）⇒ 不释放（地址栏 / 底栏收放）；
   · 任一尺寸非法 ⇒ 释放（保守：宁可让用户重按，也不留残余位移）。 */
export const VIEWPORT_HEIGHT_FRAC = 0.3;
export function viewportResetNeeded(prev, next, heightFrac = VIEWPORT_HEIGHT_FRAC){
  const ok = (v) => v && Number.isFinite(v.w) && Number.isFinite(v.h) && v.w > 0 && v.h > 0;
  if (!ok(prev) || !ok(next)) return true;
  if ((prev.w > prev.h) !== (next.w > next.h)) return true;
  if (Math.abs(next.w - prev.w) > 2) return true;
  return Math.abs(next.h - prev.h) > prev.h * heightFrac;
}

/* 水面点按 / 拖拽划水的按下态（11-loop 的 _pondDown 抽出，纯逻辑可单测）。
   lifecycle=false ⇒ 逐位复刻旧行为：不记 pointerId、后按覆盖先按、只有 up 清、cancel 不理。
   lifecycle=true  ⇒ 记 pointerId；按下时已有别的手指 ⇒ 作废（多指不是点按）；up / 拖拽只认同一根；cancel 清。
   down(e) 只在 e.button===0 时记起点；up(e) 返回 null（不算点按）或 { moved }（像素位移，由调用方判 >6）。 */
export function createTapTracker(lifecycle = true){
  let d = null;
  return {
    down(e){
      if (lifecycle && d && d.id !== e.pointerId){ d = null; return; }
      if (e.button === 0) d = { x: e.clientX, y: e.clientY, id: e.pointerId };
    },
    up(e){
      if (e.button !== 0 || !d) return null;
      if (lifecycle && d.id !== e.pointerId) return null;
      const moved = Math.hypot(e.clientX - d.x, e.clientY - d.y);
      d = null;
      return { moved };
    },
    cancel(e){ if (lifecycle && d && d.id === e.pointerId) d = null; },
    clear(){ if (lifecycle) d = null; },
    dragging(e){ return !!d && (!lifecycle || e.pointerId === d.id); },
    get pressed(){ return !!d; },
  };
}

/* ══ 7. 分享当前景色：URL hash 编解码 ══════════════════════════════════════
   形如  #v=1&s=autumn&h=17.25&w=mist&d=290&c=12.30,4.60,18.00&t=0.00,3.60,-12.00
   · 用 hash 而不是查询串：现有查询参数一大把（tier / debug / intro / guide / touch / notes /
     etiquette / walkback / visit / heroSrc / cdn / solar / refract / motion …），hash 里一个都没有，
     不可能撞名；改 hash 也不触发整页重载（同一标签页粘贴新链接 ⇒ hashchange 直接换景）。
   · v=1 是格式版本 —— 没有它就不认（别把别人随手加的 #xxx 当成机位）。
   · 精度：时辰 2 位小数（36 秒）、坐标 2 位小数（1 cm）—— 同一幅画，链接又不至于太长。
   · d（年内日序）只在**不等于该季代表日**时写：看梅机位会把日子拨到早春，只写季节会丢花期。
   · 每个字段**各自校验**：坏一个丢一个，其余照用；一个都不合法 ⇒ null（照常开园）。 */
export const VIEW_LIMITS = { xz:300, yMin:-2, yMax:200 };
const fx = (n, k) => (Math.round(n * 10 ** k) / 10 ** k).toFixed(k);
function vec3ok(a){
  return Array.isArray(a) && a.length === 3 && a.every(Number.isFinite)
    && Math.abs(a[0]) <= VIEW_LIMITS.xz && Math.abs(a[2]) <= VIEW_LIMITS.xz
    && a[1] >= VIEW_LIMITS.yMin && a[1] <= VIEW_LIMITS.yMax;
}
export function encodeView(v){
  const parts = ['v=1'];
  if (v.season) parts.push('s=' + encodeURIComponent(v.season));
  if (Number.isFinite(v.hour)){
    // 流转在午夜前可取到 23.999；量化会进位到 24.00，须再环回才满足解码的 [0,24)。
    const hour = Number(fx(((v.hour % 24) + 24) % 24, 2)) % 24;
    parts.push('h=' + hour.toFixed(2));
  }
  if (v.weather) parts.push('w=' + encodeURIComponent(v.weather));
  if (Number.isFinite(v.doy)) parts.push('d=' + Math.round(v.doy));
  if (vec3ok(v.cam) && vec3ok(v.tgt)){
    parts.push('c=' + v.cam.map(n => fx(n, 2)).join(','));
    parts.push('t=' + v.tgt.map(n => fx(n, 2)).join(','));
  }
  return parts.join('&');
}
function parseVec(s){
  if (typeof s !== 'string' || !/^-?\d+(\.\d+)?,-?\d+(\.\d+)?,-?\d+(\.\d+)?$/.test(s)) return null;
  const a = s.split(',').map(Number);
  return vec3ok(a) ? a : null;
}
/* seasons / weathers：合法取值表（由调用方从 ENV_SEASON / ENV_WEATHER 的键传进来 ——
   本模块零依赖，不自己 import 预设表）。 */
export function decodeView(hash, { seasons = [], weathers = [] } = {}){
  if (typeof hash !== 'string') return null;
  const q = hash.replace(/^#/, '');
  if (!q || q.length > 400) return null;
  const kv = new Map();
  for (const p of q.split('&')){
    const i = p.indexOf('=');
    if (i <= 0) continue;
    let val;
    try { val = decodeURIComponent(p.slice(i + 1)); } catch { continue; }
    kv.set(p.slice(0, i), val);
  }
  if (kv.get('v') !== '1') return null;
  const out = {};
  const s = kv.get('s');
  if (s && seasons.includes(s)) out.season = s;
  const w = kv.get('w');
  if (w && weathers.includes(w)) out.weather = w;
  const h = kv.get('h');
  if (h != null && /^\d{1,2}(\.\d+)?$/.test(h)){ const n = Number(h); if (n >= 0 && n < 24) out.hour = n; }
  const d = kv.get('d');
  if (d != null && /^\d{1,3}$/.test(d)){ const n = Number(d); if (n >= 1 && n <= 366) out.doy = n; }
  const c = parseVec(kv.get('c')), t = parseVec(kv.get('t'));
  if (c && t && Math.hypot(c[0] - t[0], c[1] - t[1], c[2] - t[2]) > 0.05){ out.cam = c; out.tgt = t; }
  return Object.keys(out).length ? out : null;
}

/* ══ 7. 镜前雨丝的风向（2026-11-29 · QUALITY-AUDIT A-01）══════════════════════
   2b-wind 的 WIND.uWindVec = (sin θ, −cos θ) 是**世界 XZ** 里"风推的方向"（植被风摆用它）。
   镜前雨雪（06b makeLensWeather）挂在相机上、在**相机空间**里画，旧版把 uWind.x 直接当屏幕 x 用 ⇒
   镜头转 180° 后雨往左斜、树冠往右倒；风沿视线吹时雨本该近乎竖直，却仍满斜。
   现在把世界风投到相机的右向量上：屏幕 x = dot(wind, right)，屏幕"纵深" y = dot(wind, forward)（备用）。
   right / forward 只取水平分量（相机俯仰不改变雨丝的左右倾向），零向量时退回旧值。
   `?rainwind=0` 回旧行为（逐位：out = 原 windXZ）。只认 0。 */
export function parseRainWindParam(search){
  return !/[?&]rainwind=0(?:&|#|$)/.test(String(search || ''));
}
export const RAIN_WIND = (() => {
  let on = true;
  try { on = parseRainWindParam(typeof location !== 'undefined' ? location.search : ''); } catch { /* 无 location */ }
  return { on };
})();
/** wx, wz：世界风（推的方向）；rx, rz：相机右向量的世界 XZ 分量。out 复用（帧内零分配）。 */
export function lensWindScreen(wx, wz, rx, rz, on = true, out = { x: 0, y: 0 }){
  const n = Math.hypot(rx, rz);
  if (!on || !(n > 1e-6)){ out.x = wx; out.y = wz; return out; }
  const ux = rx / n, uz = rz / n;            // 右（水平单位）
  out.x = wx * ux + wz * uz;                 // 屏幕右为正
  out.y = wx * uz - wz * ux;                 // 前向（水平）= (uz, −ux)：three 相机看 −Z、右为 +X
  return out;
}

/* ══ 8. CDN 基址白名单（2026-11-29 · QUALITY-AUDIT L-01）═══════════════════════
   13-preload 的 `?cdn=` / localStorage `suzhou-cdn-base` 原样 trim 后就拼进全部 GLB / 音频请求 ⇒
   一条分享链接即可把访客的资产请求导到任意第三方（IP 外泄、模型被替换），
   `javascript:` / `data:` / 协议相对 `//host` / 带凭据 `https://u:p@host` 也照收。
   现在只认：绝对 https:；本机调试另认 http://localhost、http://127.0.0.1、http://[::1]；
   不带凭据、不带 query / hash。不合法 ⇒ 返回 ''（= 纯本地，与没配 CDN 逐字节相同）。
   合法输入**原样返回 trim 后的字符串**（不做 URL 规范化）⇒ assetUrl 拼出的请求与旧版逐字节相同。
   `?cdnraw=1` 回旧行为（只 trim）。只认 1。 */
export function parseCdnRawParam(search){
  return /[?&]cdnraw=1(?:&|#|$)/.test(String(search || ''));
}
export function sanitizeCdnBase(raw, { rawMode = false } = {}){
  const s = typeof raw === 'string' ? raw.trim() : '';
  if (!s || rawMode) return s;
  if (!/^https?:\/\//i.test(s)) return '';
  let u;
  try { u = new URL(s); } catch { return ''; }
  if (u.username || u.password || u.search || u.hash || s.includes('#') || s.includes('?')) return '';
  if (u.protocol === 'https:') return u.hostname ? s : '';
  if (u.protocol === 'http:') return ['localhost', '127.0.0.1', '[::1]'].includes(u.hostname) ? s : '';
  return '';
}

/* ══ 9. 运行时健康摘要（2026-11-29 · polish4 B3 · QUALITY-AUDIT L-03 / L-05 / E-01）══════════
   `window.__garden.health()`：启动分段、近 N 秒帧时间 p50/p95、长任务数、GL 上下文丢失/恢复次数、
   未捕获错误计数。**只在本地读，不发任何网络请求**；`?health=log` 时每 10 秒打一行到控制台。
   帧内只做一次环形缓冲写（预分配 Float32Array，零分配）；分位数在读的时候才排序。
   纯逻辑、零依赖 —— node 单测直接驱动（probe/health-unit.mjs）。 */
export function parseHealthParam(search){
  const m = /[?&]health=([^&#]*)/.exec(String(search || ''));
  return m ? m[1] : '';
}
export function percentile(sorted, q){
  const n = sorted.length;
  if (!n) return null;
  const i = Math.min(n - 1, Math.max(0, Math.ceil(q * n) - 1));   // 最近秩法：p50 of [1..4] = 2
  return sorted[i];
}
export function createHealth({ now = () => 0, capacity = 1200 } = {}){
  const ring = new Float32Array(capacity);
  let head = 0, count = 0;
  const marks = {};
  const st = { longTasks: 0, longTaskMs: 0, ctxLost: 0, ctxRestored: 0, uncaught: 0, rejections: 0, frames: 0 };
  return {
    mark(name, t = now()){ if (!(name in marks)) marks[name] = +(+t).toFixed(1); return marks[name]; },
    frame(ms){
      if (!(ms >= 0) || !Number.isFinite(ms)) return;
      ring[head] = ms; head = (head + 1) % capacity; if (count < capacity) count++;
      st.frames++;
    },
    longTask(durMs = 0){ st.longTasks++; st.longTaskMs += +durMs || 0; },
    ctxLost(){ st.ctxLost++; },
    ctxRestored(){ st.ctxRestored++; },
    error(kind = 'uncaught'){ if (kind === 'rejection') st.rejections++; else st.uncaught++; },
    /** windowSec：只取最近这么多秒的帧（按帧时间倒序累加）；extra：宿主附加字段（如 loopErrors）。 */
    snapshot(windowSec = 10, extra = {}){
      const take = [];
      let acc = 0;
      for (let k = 0; k < count; k++){
        const v = ring[(head - 1 - k + capacity) % capacity];
        if (acc + v > windowSec * 1000 && take.length) break;
        acc += v; take.push(v);
      }
      take.sort((a, b) => a - b);
      const r1 = (v) => v === null ? null : Math.round(v * 10) / 10;
      return {
        boot: { ...marks },
        frames: { window: windowSec, n: take.length, p50: r1(percentile(take, 0.5)), p95: r1(percentile(take, 0.95)),
                  max: r1(take.length ? take[take.length - 1] : null), total: st.frames },
        longTasks: { count: st.longTasks, ms: Math.round(st.longTaskMs) },
        gl: { lost: st.ctxLost, restored: st.ctxRestored },
        errors: { uncaught: st.uncaught, rejections: st.rejections, ...(extra.errors || {}) },
        ...(extra.more || {}),
      };
    },
  };
}

/* ══ 10. 快捷键速查浮层触发键判定（纯函数）══════════════════════════════════
   按 `?` 或 `H` 切换速查浮层；组合键或焦点在可编辑输入框内时不触发，避免抢占输入。 */
export function isHelpToggleKey(e){
  if (!e || e.ctrlKey || e.metaKey || e.altKey) return false;
  const t = e.target;
  if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(String(t.tagName || '').toUpperCase()))) return false;
  /* 只认 ?：H 已被「细雨」天气占用（12-env 的 wmap），不能再抢。 */
  return e.key === '?';
}

/* ══ 11. 纯净观景模式（U）触发键 ═══════════════════════════════════════════
   隐藏全部界面只留画面；与 isHelpToggleKey 同口径（修饰键 / 长按 / 输入法 / 输入框一律不触发）。 */
export function isZenToggleKey(e){
  if (!e || e.ctrlKey || e.metaKey || e.altKey || e.repeat || e.isComposing) return false;
  const t = e.target;
  if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(String(t.tagName || '').toUpperCase()))) return false;
  return e.key === 'u' || e.key === 'U';
}

/* ══ 12. 晨昏光尘（金色时刻的阳光微尘）══════════════════════════════════════
   复用萤火粒子（零新增 draw call）：晨 5.6~9.4h、暮 16.0~19.1h 两段钟形曲线，正午为 0；
   夜（starAmount）/ 雨雪 / 浓雾一律压到 0。逃生口 ?motes=0。 */
export function parseMotesParam(search){
  return !/[?&]motes=0(?:&|#|$)/.test(String(search || ''));
}
const _bell = (h, lo, hi) => {
  if (!(h > lo && h < hi)) return 0;
  const t = (h - lo) / (hi - lo);
  return Math.sin(Math.PI * t) ** 2;
};
export function sunMoteOpacity({ hour, rain = 0, snow = 0, fog = 0, starAmount = 0, enabled = true } = {}){
  if (!enabled) return 0;
  const h = ((Number(hour) % 24) + 24) % 24;
  if (!Number.isFinite(h)) return 0;
  if (starAmount > 0.15 || rain > 0.05 || snow > 0.05 || fog > 0.0085) return 0;
  const golden = Math.max(_bell(h, 5.6, 9.4), _bell(h, 16.0, 19.1));
  const calm = Math.max(0, Math.min(1, 1 - starAmount / 0.15)) * Math.max(0, Math.min(1, 1 - Math.max(rain, snow) / 0.05));
  return 0.38 * golden * calm;
}

/* ══ 13. 「佳境」六景（一键直达的代表景色）═════════════════════════════════
   每一景都是合法三轴组合（单测对着 weatherMutexReason 断言）；act = 附带开启的节庆演出。
   view = 08d-tour 的机位 id。 */
export const CURATED_SCENES = Object.freeze([
  Object.freeze({ id: 'summerLotus', label: '荷风盛夏', season: 'summer', hour: 8.5, weather: 'clear', view: 'hall', desc: '晨光荷池 · 远香堂对景' }),
  Object.freeze({ id: 'autumnGold', label: '秋夕金波', season: 'autumn', hour: 17.15, weather: 'clear', view: 'overview', desc: '黄金暮色 · 满园秋波' }),
  Object.freeze({ id: 'springMist', label: '烟雨江南', season: 'spring', hour: 10.2, weather: 'drizzle', view: 'bridge', desc: '春雨烟岚 · 石拱桥映水' }),
  Object.freeze({ id: 'lanternNight', label: '上元灯夜', season: 'autumn', hour: 21.3, weather: 'clear', act: 'festival', view: 'hall', desc: '河灯映水 · 满园灯火' }),
  Object.freeze({ id: 'fireworksNight', label: '除夕烟火', season: 'winter', hour: 21.3, weather: 'clear', act: 'fireworks', view: 'fireworks', desc: '漫天烟火 · 彩光照庭院' }),
  Object.freeze({ id: 'snowPlum', label: '踏雪寻梅', season: 'winter', hour: 10.0, weather: 'snowclear', view: 'plumRed', desc: '雪霁初晴 · 暗香红梅' }),
]);
export function findCuratedScene(id){
  return CURATED_SCENES.find(s => s.id === id) || null;
}

/* ══ 14. 明信片闲章印文（2026-12-07）══════════════════════════════════════════
   明信片压角章原先固定钤「云根」（池南立峰之名）。现在印文可由用户自定：
     ① URL `?seal=黄氏`（可再带 `&sealstyle=zhu|bai`，朱文 / 白文），只作用于本次打开，不落盘；
     ② 「?」速查浮层底部的「明信片闲章」小输入框，存 localStorage 'garden.seal.v1'。
   优先级：URL > 存档 > 默认「云根」。印文只在 canvas fillText 里画、输入框只用 .value 回填，
   本来就不过 innerHTML；清洗仍按白名单做（只留汉字与拉丁字母），双保险，且避免奇怪字符把印面撑坏。
   白文 = 朱砂底 + 阴刻白字（原样式，默认）；朱文 = 红字白底 + 红边。 */
export const SEAL_KEY = 'garden.seal.v1';
export const SEAL_DEFAULT = '云根';
export const SEAL_MAX = 4;
export const SEAL_STYLES = Object.freeze(['bai', 'zhu']);
/* 清洗：先截 64 个码点防超长串，再按白名单逐字保留（汉字 \p{Script=Han} / A-Z a-z），
   空白、标点、尖括号、引号、控制字符、表情一律丢弃；最后截到 SEAL_MAX 个字。
   清洗后为空 ⇒ 返回 ''（调用方回落默认）。 */
export function sanitizeSealText(raw){
  if (raw == null) return '';
  let s = String(raw);
  try { s = s.normalize('NFKC'); } catch { /* 极老引擎没有 normalize：原样 */ }
  const out = [];
  for (const ch of Array.from(s).slice(0, 64)){
    if (/^[\p{Script=Han}A-Za-z]$/u.test(ch)) out.push(ch);
    if (out.length >= SEAL_MAX) break;
  }
  return out.join('');
}
export function normalizeSealStyle(v){
  const s = String(v ?? '').trim().toLowerCase();
  if (s === 'zhu' || s === '朱' || s === '朱文') return 'zhu';
  if (s === 'bai' || s === '白' || s === '白文') return 'bai';
  return null;
}
/* 存档：'{"t":"黄氏","s":"bai"}'。坏 JSON / 坏字段 ⇒ 当没存（t:'' / s:'bai'）。 */
export function parseSealPrefs(str){
  try {
    const o = JSON.parse(str);
    if (o && typeof o === 'object') return { text: sanitizeSealText(o.t), style: normalizeSealStyle(o.s) || 'bai' };
  } catch { /* 坏值 */ }
  return { text: '', style: 'bai' };
}
export function serializeSealPrefs(p){
  return JSON.stringify({ t: sanitizeSealText(p && p.text), s: normalizeSealStyle(p && p.style) || 'bai' });
}
/* URL：?seal=…&sealstyle=…；没有或清洗后为空 ⇒ 该项为 null（不覆盖存档）。 */
export function parseSealParam(search){
  let q;
  try { q = new URLSearchParams(String(search || '')); } catch { return { text: null, style: null }; }
  const t = q.has('seal') ? sanitizeSealText(q.get('seal')) : '';
  return { text: t || null, style: q.has('sealstyle') ? normalizeSealStyle(q.get('sealstyle')) : null };
}
export function resolveSeal(param, stored){
  const p = param || {}, s = stored || {};
  return {
    text: p.text || sanitizeSealText(s.text) || SEAL_DEFAULT,
    style: p.style || normalizeSealStyle(s.style) || 'bai',
  };
}

/* ── polish22 · 片尾朱印 ── */
/* 印文：`?fw=` 里的汉字 1~4 个（非汉字不入印：数字/字母刻成印不好看），缺省「拙政」。?demoseal=0 ⇒ 不钤（空数组）。polish22。 */
export function demoSealChars(search){
  let q = '';
  try { q = search ?? location.search; } catch { q = ''; }
  if (/[?&]demoseal=0(?:&|#|$)/.test(q)) return [];
  let fw = '';
  try { fw = new URLSearchParams(q).get('fw') || ''; } catch { fw = ''; }
  const han = [...fw].filter(c => /\p{Script=Han}/u.test(c)).slice(0, 4);
  return han.length ? han : ['拙', '政'];
}
/* 印文排法：四字印 2×2。缺省按**今人读法**排（横读：上 国客、下 中心）——
   12-24 现场观众多是横着读的；传统右列起竖读（右列 国客、左列 中心 ⇒ 行序 [中, 国, 心, 客]）
   横着看会读成「中国心客」，现场易误会。`&sealorder=classic` 取传统读序。一到三字印竖排一列。 */
export function sealOrder(chs, search){
  const c = chs.slice(0, 4);
  let q = '';
  try { q = search ?? location.search; } catch { q = ''; }
  if (c.length === 4 && /[?&]sealorder=classic(?:&|#|$)/.test(q)) return [c[2], c[0], c[3], c[1]];
  return c;
}
/* 园签「花信」拨盘（polish22 · 11f-yuanqian）：12 点方向 = 1 月 1 日，顺时针一圈一年。 */
export const FLOWER_MONTHS = ['梅', '杏', '桃', '牡丹', '石榴', '荷', '凤仙', '桂', '菊', '芙蓉', '山茶', '蜡梅'];
export function doyOfAngle(rad){
  const t = ((rad / (Math.PI * 2)) % 1 + 1) % 1;
  return Math.min(365, Math.max(1, Math.round(t * 365) + 1));
}
export function angleOfDoy(doy){ return ((doy - 1) / 365) * Math.PI * 2; }

/* ── 2026-12-16 · 大屏演示复核补强 ── */
/* 烟花写字的字面清洗（URL ?fw= 与现场「观众出字」F 键共用一套）：去空白、至多 4 字；空 ⇒ null。 */
export function fwWordSanitize(raw){
  if (typeof raw !== 'string') return null;
  const w = [...raw.trim()].filter(c => c.trim()).slice(0, 4).join('');
  return w || null;
}
/* 观众出字的字数（不截断；去空白后按码点数）。超 4 字时 F 键输入框提示而不是静默截掉（2026-12-17 复核）。 */
export function fwWordCount(raw){
  if (typeof raw !== 'string') return 0;
  return [...raw].filter(c => c.trim()).length;
}
/* 片尾「AI 工作量」一行：天数按开工日（北京时间）现算，到分享当天自动是准数；提交数/代码行是快照（见 DEMO_STATS 注释）。
   ?demostats=0 ⇒ 不显示（返回空串）。 */
export const DEMO_STATS = Object.freeze({
  start: '2026-09-10',          // git log --reverse 第一条提交日
  asOf: '2026-12-24',           // 下面三项的快照日（gates/srcLines 由 gate-count-sync C8 守着；commits CI 浅克隆数不准，手动对）：git rev-list --count HEAD / cat src/*.js | wc -l / verify-all SUITES
  commits: 757, srcLines: 52847, gates: 148,
});
export function demoStatsLine(nowMs, search, st = DEMO_STATS){
  let q = '';
  try { q = search ?? location.search; } catch { q = ''; }
  if (/[?&]demostats=0(?:&|#|$)/.test(q)) return '';
  const t0 = Date.parse(st.start + 'T00:00:00+08:00');
  const days = Math.max(1, Math.floor((nowMs - t0) / 86400000) + 1);
  const wan = (st.srcLines / 10000).toFixed(1).replace(/\.0$/, '');
  return `开工 ${days} 天 · ${st.commits} 次提交 · ${wan} 万行代码 · ${st.gates} 道自动化检查`;
}
/* 演示站筛选（新站一律可单独关，讲者也能按时长裁剪）：&demoreveal=0 造园推演 / &demoday=0 一日光阴 /
   &demometeor=0 流星 / &demoquad=0 四季四联 / &demoswing=0 秋千 / &demovista=0 远山飞瀑。 */
export const DEMO_STEP_FLAGS = Object.freeze({ reveal: 'demoreveal', day: 'demoday', meteor: 'demometeor',
  seasonsPreview: 'demoquad', swingKick: 'demoswing', vista: 'demovista' });
export function demoStepFilter(steps, search){
  let q = '';
  try { q = search ?? location.search; } catch { q = ''; }
  return steps.filter(s => !Object.entries(DEMO_STEP_FLAGS).some(([k, flag]) =>
    s[k] && new RegExp('[?&]' + flag + '=0(?:&|#|$)').test(q)));
}
/* 停站呼吸运镜：&demodrift=0 关。 */
export function demoDriftOn(search){
  let q = '';
  try { q = search ?? location.search; } catch { q = ''; }
  return !/[?&]demodrift=0(?:&|#|$)/.test(q);
}
