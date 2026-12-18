// 11b-vista：走模式的「驻足点」（2026-11-20 · 功能批次：加景/加玩法）。
//
// ── 解决什么问题 ────────────────────────────────────────────────────────────
// 第一人称行走（11a-walk，2026-11-16）落地后，园子"能走"但"没得读"——
// 苏州园林的看点恰是匾额题字、移步换景，走近了应该有个地方告诉你
// "你面前这块石头叫云根"。悬停标签（11-loop _tickHover）只覆盖鼠标模式，
// 走模式的相机由键盘驱动、鼠标概念不适用 ⇒ 需要一套**按距离触发**的驻足文案。
//
// ── 做法 ────────────────────────────────────────────────────────────────────
//   · 驻足点表 VISTA_SPOTS：每条 = { 触发圆心（世界坐标）, 半径, 标题, 正文 }。
//     坐标**不硬编码第二份** —— 从 08d-tour 的 VIEWPOINTS 机位 target 字段派生
//     （那是各景物的实际位置，是全园唯一坐标真值），文案从 03a-names 取
//     （SITE_NAMES/HALL_COUPLET 是展示名的唯一出处）。
//   · 走模式激活时每帧扫一遍表（≤8 条，纯距离判定，无射线成本）；
//     命中最近一条且满足「首次进入才弹 + 离开 1.5m 才允许重弹」。
//   · 呈现：右下角小卡片，pointer-events:none（不挡行走输入），Esc/离开自动收。
//     文案与 16b-artistic-note 同一气质：短、像身边导游的一句话。
//
// ── 边界（如实声明）────────────────────────────────────────────────────────
//   · 只在走模式里生效；鼠标机位模式已有悬停标签，不重复建设。
//   · VIEWPOINTS 是延迟构建的（08d-tour buildViewpoints()）⇒ 首次使用时动态
//     import 兜底；取不到坐标时驻足点静默不建（页面照常跑，只是没卡片）。
//   · 文案不新增考据断言：匾联本就是自拟的（03a-names 注释），照实引用。
//
// ── 第 4 批（2026-11-24 · 交互体验）──────────────────────────────────────────
//   · 关闭途径补齐：桌面 Esc（经 11a-walk 的 escapeFirst：卡在时 Esc 只关卡、不退步行）；
//     手机"在卡上往下滑"或"轻点卡外"。两种手势都用 window 捕获阶段的**被动**监听 + 坐标判卡矩形，
//     卡片本身仍是 pointer-events:none ⇒ 落在卡上的手指照样是转头 / 摇杆输入，走路不被打断。
//   · 关掉 ≠ 走开：用户主动关掉的那一条进 VISTA_COOLDOWN_MS（2 分钟）冷却，重开步行也不再弹；
//     冷却表放在模块级（跨 reset() 存活）—— reset 只清"本轮已弹过"。判定在 00c-ux（纯 node 可测）。
import { HALL_COUPLET, SITE_NAMES } from './03a-names.js';
import { VISTA_COOLDOWN_MS, pickVistaSpot, classifyCardGesture, MOTION } from './00c-ux.js';

const RADIUS = 3.5;        // 进入半径（m）；单条可用 SPOT_DEFS 的 r 覆盖
const REENTER_GAP = 1.5;    // 离开这么多米才允许重弹（防边界抖动反复弹）

/* 驻足点定义：vp 取 VIEWPOINTS 里机位的 id，spot 取 target（景物实际位置）。
   anchor 字段是"卡片描述的景物"——文案围绕它写，与机位 id 可以不同。 */
const SPOT_DEFS = [
  { vp:'stele',    anchor:'题名石', title:'「云根」题名石',
    text:'池南特置立峰的题名石。「云根」二字取石中云气之意：' +
         '古人谓石有窍如云所出，故以云名石。' },
  { vp:'hall',     anchor:'远香堂', title:'远香堂',
    text:'园中主堂，四面厅形制。' +
         '堂前题联「' + HALL_COUPLET.upper + '，' + HALL_COUPLET.lower + '」——' +
         '水月在前，荷风在侧，联语即是对景。' },
  { vp:'pavilion', anchor:'荷风四面', title:'荷风四面',
    text:'池东临水凉亭。盛夏凭栏，四面皆荷——' +
         '亭名取周敦颐《爱莲说》「香远益清」意，风过处满池皆香。' },
  { vp:'hero',     anchor:'立峰', title:'太湖石立峰',
    text:'太湖石讲究「瘦、皱、漏、透」。眼前这峰四德俱全，' +
         '孔窍相通可引风穿堂，雨后石润如云出岫。' },
  /* ── 2026-11-25 第二批（驻足点 4→8）：19 个巡游机位只讲了 4 个。
     新四站的共同标准：① 常年可看（不限季节，梅/桂这种季节限定的不进——卡片没有季节开关，
     夏天弹"红梅"就是穿帮）；② 步行可达（walkFloor 在 3.5m 内有非空脚印，见
     outputs/_diag/vista-walk-20261125.mjs 的 reachability 臂——koi（池心 4.1m 够不着）、
     bridge-center 初版同样存疑，都是这么筛掉又加回来的）；③ 文案同一气质（短、导游一句话）。
     桥（deck 可走，walk-real-guard B 段实测南端台阶 0.296→1.302→2.099逐级可上）、
     匾（堂前）、灯（石板路）、厩（院场）四处都是脚能到的地方。 */
  /* 桥名取 03a SITE_NAMES.bridge（与悬停标签 / 巡游按钮 / 字幕同一个名字；2026-11-26 前巡游叫「曲桥」——
     曲桥是折线平桥，这里是单孔半圆石拱桥，名不副实）。桥洞是**半圆**拱（05 makeArchBridge hole.absarc），
     不是整圆 —— 整圆要靠水里那一半倒影补上。 */
  { vp:'bridge',    anchor:SITE_NAMES.bridge, title:SITE_NAMES.bridge,
    text:'一拱跨两岸。半圆桥洞与水中倒影合成一轮满月——站上桥顶低头看，水里还有一座。' },
  /* 触发区（2026-11-26 · 复核②）：匾在前檐 (0,·,−8.9)，与远香堂 target (0,·,−12) 只隔 3.1m，
     同为 3.5m 半径时远香堂卡要进门 1.6m 才弹。匾本来就该在台阶上仰头读（5m 高，站在檐下反而看不全），
     所以把匾的触发圆心往南挪 2m 到上层台基前沿 (0,−6.9)、半径 3.0 ⇒ 踏上台阶（z≈−3.9）先读匾，
     走到门槛（z≈−8.5，远香堂半径边）再讲堂；两圆心相距 5.1m。坐标仍从机位 target 派生，只加偏移。 */
  { vp:'plaque',    anchor:'堂匾', title:'堂额「' + SITE_NAMES.hall + '」', off:[0, 2.0], r:3.0,
    /* 堂名从 03a-names 取（文件头约定：展示名唯一出处；04 匾额贴图同源），不另写一份 */
    text:'檐下正中高悬「' + SITE_NAMES.hall + '」三字。匾是园子的脸——先认字，再看景。' },
  { vp:'lantern',   anchor:'石灯笼', title:'路灯笼',
    text:'马厩到院子的石板路，两侧隔一段一对石灯——晚上进出，路是亮的。' },
  { vp:'stable',    anchor:'马厩', title:'马厩院场',
    text:'辕马歇槽，马夫添草——院场里养着园子的车马，是活物。' },
];

/* DOM：右下角卡片（挂在 body，独立于 #env 面板 —— 那是交互面板，这是被动的展示件）。 */
let _el = null, _dismiss = null;
const _cooldown = new Map();   // 景点名 → 冷却截止（performance.now 毫秒）；模块级 ⇒ 跨轮步行存活
function ensureEl(){
  if (_el) return _el;
  _el = document.createElement('div');
  _el.id = 'vista-card';
  _el.hidden = true;
  const motionCss = MOTION.reduced ? 'transform:none;' : 'transition:opacity .3s,transform .3s;transform:translateY(8px);';
  _el.style.cssText =
    'position:fixed;right:max(24px, calc(env(safe-area-inset-right, 0px) + 12px));bottom:max(24px, calc(env(safe-area-inset-bottom, 0px) + 12px));max-width:340px;padding:14px 18px;' +
    'background:rgba(252,248,238,.92);backdrop-filter:blur(10px);-webkit-backdrop-filter:blur(10px);' +
    'color:#302c25;border:1px solid rgba(138,122,95,.28);border-left:3px solid #b84434;' +
    'border-radius:6px;z-index:12;font:13px/1.7 serif;box-shadow:0 10px 28px rgba(24,20,14,.26);' +
    'pointer-events:none;opacity:0;' + motionCss;
  _el.innerHTML = '<b style="font-size:15px;display:block;margin-bottom:4px;padding-right:28px"></b>' +
    '<span></span>' +
    '<button type="button" aria-label="关闭介绍" style="position:absolute;top:8px;right:8px;' +
    'width:32px;height:32px;border:none;background:transparent;color:#8a7a5f;font-size:16px;' +
    'line-height:1;pointer-events:auto;cursor:pointer">✕</button>';
  _el.querySelector('button').addEventListener('click', (e) => {
    /* 移动端收口（2026-11-22 #3A）：桌面有 Esc，手机没有 —— 卡片此前只能走开消。
       容器保持 pointer-events:none，只有按钮自身 auto不吞行走手势。
       visited 已记 ⇒ 同一圈内不再重弹。 */
    e.stopPropagation();
    if (_dismiss) _dismiss();
  });
  document.body.appendChild(_el);
  return _el;
}

/* 批五十三：createVista 的手机关闭手势（touch pointerdown/up/cancel 三只被动捕获监听 + 每指起点表 _downs）
   原样抽成同文件私有 helper；只依赖 dismiss 回调与模块级 _el，监听注册次序与 options 不变。 */
function vistaDismissGestures(dismiss){
  /* 手机关闭手势：只认 touch；pointerdown 记起点与"是否落在卡上"，pointerup 分类。
     ⚠️ 全程 passive、不 preventDefault、不 stopPropagation —— 同一根手指照常驱动摇杆 / 转头。
     ⚠️ 落在 #env 面板 / ✕ 按钮上的不算"卡外"（它们各有自己的点击语义）。 */
  const _downs = new Map();
  addEventListener('pointerdown', (e) => {
    if (e.pointerType !== 'touch' || !_el || _el.hidden) return;
    if (e.target && e.target.closest && e.target.closest('#env, #vista-card button')) return;
    const r = _el.getBoundingClientRect();
    const onCard = e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom;
    _downs.set(e.pointerId, { x:e.clientX, y:e.clientY, t:performance.now(), onCard });
  }, { capture:true, passive:true });
  addEventListener('pointerup', (e) => {
    const d = _downs.get(e.pointerId);
    if (!d) return;
    _downs.delete(e.pointerId);
    if (!_el || _el.hidden) return;
    if (classifyCardGesture(d, { x:e.clientX, y:e.clientY, t:performance.now() })) dismiss();
  }, { capture:true, passive:true });
  addEventListener('pointercancel', (e) => { _downs.delete(e.pointerId); }, { capture:true, passive:true });
}

export function createVista({ walkState }){  let spots = null;         // [{x,z,r,title,text,name}]
  let building = false;     // buildSpots 动态 import 在飞 ⇒ 防重入
  let current = -1;         // 当前展示的驻足点下标
  let visited = new Set();  // 本轮步行已弹过的点
  let shownAt = -Infinity;  // 当前卡弹出的时刻（performance.now 毫秒）
  /* 简化策略：一条驻足点每轮步行只弹一次（visited 集合）。
     走回头路不刷屏，比"离开重弹"体验稳，规则也一眼能懂。 */

  async function buildSpots(){
    if (spots || building) return;
    building = true;
    let VPS = null;
    try {
      /* 只读 VIEWPOINTS 现值 —— 它由 08-assemble 在装配时调 buildViewpoints(HERO_POS)
         同步建好（08-assemble.js:810），本模块不重复构建（那需要 HERO_POS 参数，
         重复调用还会把机位表整个重建一遍）。装配未完成时这里拿到 null ⇒ spots
         留空、下一轮步行重试（buildSpots 在 spots===null 时每帧都会再试）。 */
      const m = await import('./08d-tour.js');
      VPS = m.VIEWPOINTS;
    } catch { building = false; return; }
    building = false;
    if (!Array.isArray(VPS) || !VPS.length) return;
    spots = [];
    for (const d of SPOT_DEFS){
      const v = VPS.find(x => x && x.id === d.vp);
      if (v && v.target){
        /* t 持有 target 的**引用**而不是拷一份：题名石（stele）机位在立峰延迟批里按实测几何回填
           （08-assemble vpS.target.set），回填前与立峰（hero）同一个 target。拷值的话，回填前进过一次
           步行就永远停在立峰身上；持引用则每帧 syncSpots 读到回填后的位置。回填前两点重合时由
           pickVistaSpot 的"同分取下标小"定次序（stele 在前），不随浮点抖动。 */
        const off = d.off || [0, 0];
        spots.push({ t:v.target, ox:off[0], oz:off[1], x:v.target.x + off[0], z:v.target.z + off[1],
                     r:d.r || RADIUS, title:d.title, text:d.text, name:d.anchor });
      }
    }
  }

  function hide(){
    current = -1;
    if (!_el || _el.hidden) return;
    _el.hidden = true; _el.style.opacity = '0';
    if (!MOTION.reduced) _el.style.transform = 'translateY(8px)';
  }
  /* 用户主动关（✕ / Esc / 下滑 / 点卡外）：记冷却再收。走开自动收走 hide()，不记冷却。 */
  function dismiss(){
    if (current >= 0 && spots && spots[current]){
      _cooldown.set(spots[current].name, performance.now() + VISTA_COOLDOWN_MS);
    }
    hide();
  }
  _dismiss = dismiss;
  /* Esc 先关卡（11a-walk 的 escapeFirst 调它）：卡在 ⇒ 关掉并返回 true（这一下 Esc 被吃掉）。 */
  function dismissIfOpen(){
    if (!_el || _el.hidden) return false;
    dismiss();
    return true;
  }
  vistaDismissGestures(dismiss);   // 批五十三：原内联 19 行手机关闭手势（L166–184）原样抽去同文件 vistaDismissGestures(…)

  let _probeWait = 0;
  /* 每帧由走模式 tick 调（walk.update 之后）—— 未激活或表没建好直接回。 */
  function update(){
    if (!walkState().active){ hide(); return; }
    if (spots === null){
      /* 装配未完成时 VIEWPOINTS 还是 null：降频重试（动态 import 有模块缓存，
         但每帧起一个 Promise 也没必要 —— 30 帧一次足够，building 标志兜并发）。 */
      if (_probeWait++ % 30 === 0) buildSpots();
      return;
    }
    if (!spots.length) return;
    const cx = cameraPosX(), cz = cameraPosZ();
    for (let i = 0; i < spots.length; i++){ const s = spots[i]; s.x = s.t.x + s.ox; s.z = s.t.z + s.oz; }
    const now = performance.now();
    /* 命中：可弹点里 距离/半径 最小的一条 ⇒ 弹卡并记 visited（一条点一轮只讲一遍，走回头路不刷屏）。
       正在显示的卡 VISTA_HOLD_MS 内不被相邻点顶掉（判据见 00c-ux pickVistaSpot）。
       卡片在播时只看"是否还站在原点半径+缓冲内"，站远即收。 */
    const best = pickVistaSpot(spots, cx, cz, { visited, cooldown:_cooldown, now, current, shownAt });
    if (best >= 0){
      const s = spots[best];
      const el = ensureEl();
      el.querySelector('b').textContent = s.title;
      el.querySelector('span').textContent = s.text;
      el.hidden = false;
      requestAnimationFrame(() => {
        el.style.opacity = '1';
        el.style.transform = 'none';
      });
      visited.add(best);
      current = best; shownAt = now;
    } else if (current >= 0){
      const s = spots[current];
      const dx = cx - s.x, dz = cz - s.z;
      if (dx*dx + dz*dz > (s.r + REENTER_GAP) ** 2) hide();
    }
  }

  /* 步行重开（Esc 后再按"步行"）算新的一轮：清 visited，让所有点可重弹。 */
  function reset(){ visited.clear(); hide(); current = -1; }

  /* 相机坐标的取法：11-loop 把 camera 传进来而不是本模块自己 import ——
     保持零静态依赖环（11-loop ← 11b 不新增反向边）。 */
  let _cam = null;
  function setCamera(c){ _cam = c; }
  function cameraPosX(){ return _cam ? _cam.position.x : 0; }
  function cameraPosZ(){ return _cam ? _cam.position.z : 0; }

  return { update, reset, setCamera, hide, dismiss, dismissIfOpen,
           cooldownLeft: (name) => Math.max(0, (_cooldown.get(name) || 0) - performance.now()) };
}

/* 注入 DOM 存在性检查：删掉本文件页面照常跑（走模式只是没卡片），与 16b 同一声明。 */
