// 11h-guide.js — 2026-12-18 硬化批四十二：自 11-loop.js 原样搬出（逐行原文，函数体与注释逐字节未改；10 个顶层声明行前加 export + 1 个写入口 markAfterIntroPending）。
//   ⚠️ 唯一跨模块写口：`_afterIntroPending` 原由 11-loop 的开场首帧直接赋值 `= true`、由本模块 `afterIntroTick` 读并清零。
//      ES 模块导入绑定只读（import-audit 会红：Assignment to constant variable）⇒ 状态留在本模块私有，11-loop 改调 `markAfterIntroPending()`（函数体只 `_afterIntroPending = true;`）。
// 内容：首次引导（P2-7）+ 触控口径 + 池水邀请 —— 原 11-loop.js L2675–2863 共 189 行：
//   · VIEWER_OFF：00c-ux VIEWER_OFF_SHARED 的本地别名（?viewer=0 小白视角总开关；原 L2675–2677 注释 + 声明），本模块导出、11-loop 以同名导入继续使用（QOS 提示文案 L650 与首帧 afterIntroTick 门 L2334）；
//   · GUIDE_STEPS_NEW / GUIDE_STEPS_OLD / GUIDE_STEPS（VIEWER_OFF 选白话新版或旧文案）；
//   · POOL_INVITE_KEY / poolInviteOnce（池水邀请 toast，只邀一次，自动化下不弹，?hint=1 放行）；
//   · _afterIntroPending（私有）/ markAfterIntroPending（导出写口，11-loop 开场首帧调用）/ afterIntroTick（开场运镜播完再弹引导/邀请；主循环 frameWork 每帧调）；
//   · GUIDE_KEY / GUIDE_FORCE / GUIDE { on, i, shownAt }；
//   · guideTouchUI（触控/窄屏口径单一真值：?touch=1/0 覆盖，否则 matchMedia('(max-width:768px), (hover:none)')）；
//   · guideEl / guideRender（把光环画到目标上、桌面代开抽屉、触屏只指点方印）/ guideStart / guideNext / guideStop / guideMaybeAuto（自动化下不自动弹）；
//   · bindGuide IIFE（点击下一步/跳过、2.5s 静置期后首次交互即消失、resize 重绘）。
// 为什么切出去：这一簇只读写自己的模块级状态 + DOM，与 11-loop 余部通过 11 个导出名相连（VIEWER_OFF / GUIDE_STEPS / markAfterIntroPending / afterIntroTick / poolInviteOnce / guideMaybeAuto / guideTouchUI / guideStart / guideNext / guideStop / GUIDE）。
// 依赖只读：00-config HOOKS、00c-ux VIEWER_OFF(as VIEWER_OFF_SHARED)/HINT_FORCE、02-scene PROBE_DRIVEN、08-assemble introActive。
// 依赖单向：本模块不 import 11-loop；11-loop 在 import 表末尾取本模块的名字（模块求值时即完成 bindGuide IIFE 挂载监听；__GARDEN_FULL 经同名绑定暴露 guideStart/Next/Stop/guideState）。
import { HOOKS } from './00-config.js';
import { VIEWER_OFF as VIEWER_OFF_SHARED, HINT_FORCE } from './00c-ux.js';
import { PROBE_DRIVEN } from './02-scene.js';
import { introActive } from './08-assemble.js';

/* polish14 · 小白视角总开关：?viewer=0 一键退回 polish13 的口径（文案 / 引导时机 / 邀请 toast 全部还原）。
   polish15 起判据统一在 00c-ux（VIEWER_OFF），这里只保留本地名以免动到下面大量引用。 */
export const VIEWER_OFF = VIEWER_OFF_SHARED;
/* V3：引导三步改白话。为什么：小白读不懂「1.6m」「四根轴」这种工程口吻；
   触屏上没有鼠标，所以 textTouch 里绝不出现「右键」。旧文案原样留作 GUIDE_STEPS_OLD 给逃生口用。 */
const GUIDE_STEPS_NEW = [
  { sel:null,                   title:'壹 · 转一转',   text:'拖一拖转视角，滚轮推近拉远；双击某个东西，镜头就对准它；右键拖动可以平移。',
    textTouch:'拖一拖转视角，双指捏合推近拉远；双击某个东西，镜头就对准它。' },
  { sel:'#env .drawer-toggle',  title:'贰 · 换天时',   text:'点这里打开「游园设置」：换个时辰、季节、天气，园子跟着变。',
    textTouch:'点左下角写着「游园设置」的方印：换个时辰、季节、天气，园子跟着变。' },   // 必须含"方印"：mobile-panel-guard 断言触屏文案指明点哪里
  { sel:'button[data-act="tour"]', title:'叁 · 有人带', text:'点「巡游」，有人带你走一圈；「明信片」把这一刻存成一张画。',
    textTouch:'点开左下的方印，再点「巡游」，有人带你走一圈；「明信片」把这一刻存成一张画。' },
];
const GUIDE_STEPS_OLD = [
  { sel:null,                   title:'壹 · 转一转',   text:'按住画布拖动，绕着园子转；滚轮推近拉远（能一路推到 1.6m 看细节）；双击某个东西＝把镜头对准它；右键拖动＝平移，走到院角去。',
    textTouch:'单指拖动绕着园子转；两指捏合推近拉远（能一路推到 1.6m 看细节）；双击某个东西＝把镜头对准它；两指拖动＝平移，走到院角去。' },
  { sel:'#env .drawer-toggle',  title:'贰 · 换天时',   text:'这里展开四根轴：时段 / 季节 / 天气 / 时辰 —— 随便换，园子跟着变。',
    textTouch:'点一下左下角这枚方印，四根轴（时段 / 季节 / 天气 / 时辰）就在它上面展开 —— 随便换，园子跟着变。' },
  { sel:'button[data-act="tour"]', title:'叁 · 有人带', text:'「巡游」自动带你逛一圈并讲解；「明信片」把这一刻存成一张画。',
    textTouch:'点开左下的方印，面板里除了四根轴，还有「巡游」和「明信片」：一个带你逛一圈并讲解，一个把这一刻存成一张画。' },
];
export const GUIDE_STEPS = VIEWER_OFF ? GUIDE_STEPS_OLD : GUIDE_STEPS_NEW;
/* V2/V4：开场运镜在播时先记一笔，等它结束（走完或被打断，两者最终都是 INTRO.on→false）再弹。
   为什么：原来引导和 5.4s 运镜同时出现，用户一边看飞行一边被要求读字，两头都没看进去。 */
let _afterIntroPending = false;
/* 批四十二：跨模块写口 —— 原 11-loop 首帧 `_afterIntroPending = true;` 的直接赋值改成调这里（导入绑定只读，状态只有本模块能改）。 */
export function markAfterIntroPending(){ _afterIntroPending = true; }
const POOL_INVITE_KEY = 'garden.poolInvite.v1';
export function poolInviteOnce(){
  /* V4：只邀请一次（localStorage 记账）；自动化下不弹 —— feedback-guard 等门禁会数 toast，别给它们添噪声。
     `?hint=1` 强制放行（polish15），让这条也能被自动覆盖。 */
  if (VIEWER_OFF || (PROBE_DRIVEN && !HINT_FORCE)) return;
  try { if (localStorage.getItem(POOL_INVITE_KEY) === '1') return; localStorage.setItem(POOL_INVITE_KEY, '1'); } catch { return; }
  HOOKS.feedback?.('点一下池水试试', 'hint');
}
export function afterIntroTick(){
  if (!_afterIntroPending || introActive()) return;
  _afterIntroPending = false;
  guideMaybeAuto();
  poolInviteOnce();
}
const GUIDE_KEY = 'garden.guided.v1';
/* ?guide=1 强制弹出：给门禁（以及想预览引导的人）一条绕过"自动化下不自动弹"的路。
   没有它，guide-guard 就只能测 `guideStart()`，测不到真实用户会走的那条自动弹路径。 */
const GUIDE_FORCE = (() => { try { return /[?&]guide=1/.test(location.search); } catch { return false; } })();
export const GUIDE = { on:false, i:0, shownAt:0 };   // shownAt：本轮引导出现的时刻（静置期用，见 bindGuide）
/* ── 引导要不要按"触控口径"说话/动手？ ──
   判据与 CSS 那条窄屏/触控媒体查询**同一条件**（单一真值来源）：面板在
   `(max-width:768px)` 或 `(hover:none)` 时走的是"手机版式"（见 index.html 同名媒体查询），
   ⚠️ 2026-10-12：index.html 两条窄屏 @media 的断点由 520 抬到 768（补的是 521~767px 且
      hover:hover 那一带 —— 旧断点下该带落回桌面版式、按钮约 28px）。本表达式是那条媒体
      查询的**复制品**，必须同源同值，见 index.html:473-480 与 README:672。
   引导的文案与"要不要替用户把面板推开"必须按同一口径决定，否则手机上会出现
   "引导按桌面逻辑把面板推出来"这种自相矛盾。
   `?touch=1 / ?touch=0` 是本项目探针惯例的显式覆盖（同 ?guide=1 / ?tier=）。 */
export function guideTouchUI(){
  try {
    if (/[?&]touch=1/.test(location.search)) return true;
    if (/[?&]touch=0/.test(location.search)) return false;
  } catch { /* 少见的 location 不可读，按媒体查询走 */ }
  try { return matchMedia('(max-width:768px), (hover:none)').matches; } catch { return false; }
}
function guideEl(){ return document.getElementById('guide'); }
function guideRender(){
  const el = guideEl(); if (!el) return;
  const step = GUIDE_STEPS[GUIDE.i]; if (!step) return;
  const ring = el.querySelector('.g-ring'), bub = el.querySelector('.g-bubble');
  const touchUI = guideTouchUI();
  /* 目标是抽屉里的按钮（如「巡游」）时，收起状态量不到矩形、光环会画在 0,0 ⇒ 必须先把面板打开。
     ⚠️ 但**触屏档不许代开**（老黄 2026-10-07："入场功能选项卡不要马上显示，点击那个小按钮
     再出现"）：手机上替用户推开一整块面板既挡掉半个画面，又抢走了他"点开"的动作 ——
     实测引导走到第 3 步时手机/平板上的面板就是这么自己弹出来的。
     所以触屏改把光环打在方印上、文案也改成"点这里"，让用户自己点；
     桌面（有鼠标）保持代开 —— 鼠标本来就是"指哪打哪"，那一步只有代开才量得到按钮矩形。 */
  let sel = step.sel;
  if (step.sel && step.sel.indexOf('data-act') >= 0){
    if (touchUI){
      sel = '#env .drawer-toggle';
    } else {
      const env = document.getElementById('env');
      if (env && !env.classList.contains('expanded')){
        const t = env.querySelector('.drawer-toggle');
        /* 走**真实点击**而不是 classList.add：抽屉的 setOpen 会把 aria-expanded 一起写上，
           直接改类会让"屏幕阅读器听到的"和"眼睛看到的"不一致（本门有一条判据守它）。 */
        if (t) t.click();
      }
    }
  }
  let r = null;
  if (sel){
    const t = document.querySelector(sel);
    if (t){ const b = t.getBoundingClientRect(); r = { left:b.left, top:b.top, width:b.width, height:b.height }; }
  }
  /* 量不到（元素隐藏 / 窄屏折叠）就退化成画布中心的圆，别画出一个 0×0 的光环 */
  if (r && r.width < 4) r = null;
  if (!r){ const w = 160; r = { left:innerWidth/2 - w/2, top:innerHeight/2 - w/2, width:w, height:w }; }
  const pad = 10;
  ring.style.left   = (r.left - pad) + 'px';
  ring.style.top    = (r.top  - pad) + 'px';
  ring.style.width  = (r.width  + pad * 2) + 'px';
  ring.style.height = (r.height + pad * 2) + 'px';
  /* 气泡放在**环的反侧**：三个目标的环都在屏幕下半部（或正中），气泡就一律去顶部，
     绝不压住左下角的 #env 锚点 —— 那正是探针第一个要点的元素。 */
  const upper = (r.top + r.height / 2) < innerHeight * 0.42;
  /* 2026-12-02 安全区：刘海 / 手势条机型上气泡不贴进去；无安全区时 max() 取 16px，与原值相同。 */
  bub.style.top    = upper ? 'auto' : 'max(16px, calc(env(safe-area-inset-top, 0px) + 8px))';
  bub.style.bottom = upper ? 'max(16px, calc(env(safe-area-inset-bottom, 0px) + 8px))' : 'auto';
  bub.querySelector('b').textContent = step.title;
  /* 触屏档用 textTouch：触屏只有"点"这一条路，所以文案得说"点一下方印"；
     桌面档保留默认文案（滚轮 / 拖动那些说法在触屏上是错的）。 */
  bub.querySelector('span').textContent =
    (touchUI && step.textTouch) ? step.textTouch : step.text;
  const next = bub.querySelector('button[data-g="next"]');
  next.textContent = GUIDE.i === GUIDE_STEPS.length - 1 ? '知道了' : '下一步';
  const dots = bub.querySelector('.g-dots');
  dots.innerHTML = '';
  for (let k = 0; k < GUIDE_STEPS.length; k++){
    const i = document.createElement('i');
    if (k === GUIDE.i) i.className = 'on';
    dots.appendChild(i);
  }
}
export function guideStart(){
  const el = guideEl(); if (!el) return false;
  GUIDE.on = true; GUIDE.i = 0;
  GUIDE.shownAt = performance.now();   // 静置期起点（见 bindGuide 的 dismiss）
  el.classList.add('on');
  guideRender();
  return true;
}
export function guideNext(){
  GUIDE.i++;
  if (GUIDE.i >= GUIDE_STEPS.length){ guideStop(); return false; }
  guideRender();
  return true;
}
export function guideStop(){
  const el = guideEl(); if (!el) return false;
  GUIDE.on = false;
  el.classList.remove('on');
  try { localStorage.setItem(GUIDE_KEY, '1'); } catch { /* 隐私模式下写不了，静默 */ }
  return false;
}
export function guideMaybeAuto(){
  /* ⚠️ 被自动化驱动时**不自动弹**（与 QOS 免疫同一条判据：`navigator.webdriver`）。
     这不是为了迁就测试 —— 气泡是固定压在画面上的一块深色面板，mist-guard /
     lamp-guard / reel-guard 这些**量像素**的门禁会把它当成画面的一部分采进去
     （实测：mist-guard 的 x=590 那一列正好落在气泡里，山−天从 −6.86 变 +23.27，假红）。
     引导本身仍可用：`guideStart()` / 三步翻页 / 收起全部照常，guide-guard 就走这条路。
     ⚠️ `?guide=1` 是唯一例外：门禁靠它验"真·自动弹"那条路径（见 GUIDE_FORCE）。 */
  if (PROBE_DRIVEN && !GUIDE_FORCE) return false;
  let done = false;
  try { done = localStorage.getItem(GUIDE_KEY) === '1'; } catch { /* 读不了就当没看过 */ }
  if (!done) guideStart();
  return GUIDE.on;
}
(function bindGuide(){
  const el = guideEl(); if (!el) return;
  const bub = el.querySelector('.g-bubble');
  bub.addEventListener('click', (e)=>{
    const b = e.target.closest('button[data-g]');
    if (!b) return;
    if (b.dataset.g === 'skip') guideStop(); else guideNext();
  });
  /* 首次交互即消失。⚠️ 落在气泡上的交互不算 —— 否则点「下一步」会自己把自己关掉。
     ⚠️⚠️ 2026-11-12 加"静置期"（GUIDE_HOLD_MS）：老黄把项目发朋友体验时反馈
     "加载完不知所措" —— 根因是这条 dismiss 监听的是 capture 阶段的 pointerdown：
     用户**任何**点击（哪怕只是想拖一下画面看看）都会当场把引导关掉，
     而他还没读到第一句在讲什么。引导一旦关掉就写 localStorage，之后再也不弹。
     这不是"用户已经会用了"，是"用户还没开始看就被拿走了"。
     现在的口径：引导出现后 **2.5 秒内**的交互不关闭它（让第一句至少被看见），
     2.5 秒之后恢复"首次交互即消失"（该行为是原来明确设计过的，不改）。
     点气泡上的「跳过 / 下一步」不受静置期限制 —— 那是用户的主动选择。
     ⚠️ 静置期只影响"关不关"，**不影响**底下画布的拖动：引导容器是
        pointer-events:none，只有气泡自己接管点击，所以这 2.5 秒里用户照样能转视角。 */
  const GUIDE_HOLD_MS = 2500;
  const dismiss = (e)=>{
    if (!GUIDE.on) return;
    if (e.target && e.target.closest && e.target.closest('#guide')) return;   // 气泡上不算
    /* 静置期：从**这一轮引导出现**算起不足 GUIDE_HOLD_MS 时不关。
       ⚠️ 用 GUIDE.shownAt（在 guideStart 里写）而不是在这里劫持 guideStart ——
          guideStart 在 2115 行就被拷进 __GARDEN_FULL 暴露给门禁了，
          在这里重赋值只会改到本地名，门禁拿到的仍是原函数，两边行为不一致。 */
    if (performance.now() - (GUIDE.shownAt || 0) < GUIDE_HOLD_MS) return;
    guideStop();
  };
  addEventListener('pointerdown', dismiss, true);
  addEventListener('wheel', dismiss, { passive:true, capture:true });
  addEventListener('keydown', dismiss, true);
  addEventListener('resize', ()=>{ if (GUIDE.on) guideRender(); });
})();
