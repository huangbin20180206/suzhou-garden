// 11c-feedback：交互体验层 ⑤ 轻提示 / ⑤′ 反馈出口（2026-12-18 硬化批九，从 11c-ux.js 原样搬出）。
//
// 为什么单独成文件：toast / feedback / 队列 / 注入样式自成一簇（原 11c-ux.js L114–240 + SHORTCUT_CSS），
//   只依赖 MOTION 一个符号；搬出后 11c-ux.js 807 → 664 行，退出模块债台账，调用方零改动。
// 职责：feedback() 是「操作 → 回执」的唯一出口；toast() 是其中一行字的壳；ensureFeedbackCss() 把
//   FEEDBACK_CSS + SHORTCUT_CSS 一次注入成 <style id="ux-feedback-css">（速查浮层的 class 样式共用这一张表）。
// 依赖方向：11c-ux → 本模块 → 00c-ux（MOTION）；本模块不反向 import 11c-ux，无环。
import { MOTION } from './00c-ux.js';

/* ── ⑤ 轻提示 ── 顶部居中一行字。position:fixed + 运行期创建 ⇒ 不进任何既有面板、不改布局门的量。
   2026-12-08（polish11 · T3.1）：加第三个参数 kind（info / done / busy），只决定**左侧小印字符**与颜色。
   底/字/圆角/位置/z-index 全部仍是原来那套内联样式（像素不变）；kind 走 data-kind，字符由注入的
   `::before` 规则给 —— 用 CSS 伪元素而不是拼进 textContent，是为了让 `#ux-toast` 的**文本内容**
   保持原样（既有 toast 文案与任何按文本断言的写法都不受影响）。
   ms<=0 = 常驻，直到下一次 toast（busy 用）。旧两参数调用逐字等价。 */
let _toastEl = null, _toastTimer = 0, _feedbackCss = null;
/* polish12 逃生口：?toastfx=0 ⇒ toast 样式回到旧版（serif 字体、z-index 14、无色条、无 6px 入场位移）。
   只管外观；排队逻辑另由 ?toastq=0 控制，两个开关互不牵连。 */
const TOASTFX = !/[?&]toastfx=0(?:&|#|$)/.test((() => { try { return location.search; } catch { return ''; } })());
/* 隐藏态位置：开关关闭或 reduced 时与定格位置相同 ⇒ 不位移 */
const TOAST_OFF = (!TOASTFX || MOTION.reduced) ? 'translateX(-50%)' : 'translate(-50%,-6px)';
const FEEDBACK_CSS =
  '#ux-toast::before{content:"·";margin-right:7px;color:#8A7A5F}' +
  '#ux-toast[data-kind="done"]::before{content:"✓";color:#2E7D5B;font-weight:600}' +
  '#ux-toast[data-kind="busy"]::before{content:"…";color:#A67F4C}' +
  /* polish12 · A2：error 用朱红小印，跟 done 的绿、busy 的褐区分开；只动伪元素，底色不变 */
  '#ux-toast[data-kind="error"]::before{content:"!";color:#B23A2E;font-weight:700}' +
  /* polish12 · A2 追加：error/done 左侧 3px 色条。用 ::after 而不是 border-left/box-shadow ——
     那两个写在内联样式里，样式表盖不过；info/busy 不画，白天常见的 info 像素不变 */
  /* ?toastfx=0 时整组色条规则不注入 */
  (TOASTFX ?
  '#ux-toast[data-kind="error"]::after,#ux-toast[data-kind="done"]::after{content:"";position:absolute;left:0;top:6px;bottom:6px;width:3px;border-radius:0 2px 2px 0}' +
  '#ux-toast[data-kind="error"]::after{background:var(--ui-red,#B23A2E)}' +
  '#ux-toast[data-kind="done"]::after{background:#2E7D5B}' +
  /* polish12 · A4 追加：hint（灰按钮/非法组合的原因提示）只加淡赭色条，不加"!"小印 —— 它是说明，不是报错。
     色值走令牌 --ui-hint：白天值在这里兜底，夜间由 12-env 主题段改写 */
  '#ux-toast[data-kind="hint"]::after{content:"";position:absolute;left:0;top:6px;bottom:6px;width:3px;border-radius:0 2px 2px 0;background:var(--ui-hint,#C49A6C)}' : '') +
  /* 计算中的按钮：轻微呼吸光（不做进度条 —— 同步阻塞下根本没有可画的进度） */
  '#env button.busy{animation:ux-busy 1.1s ease-in-out infinite}' +
  '@keyframes ux-busy{0%,100%{opacity:.55}50%{opacity:1}}' +
  '@media (prefers-reduced-motion:reduce){#env button.busy{animation:none;opacity:.72}}';
export function ensureFeedbackCss(){
  if (_feedbackCss) return;
  _feedbackCss = document.createElement('style');
  _feedbackCss.id = 'ux-feedback-css';
  _feedbackCss.textContent = FEEDBACK_CSS + SHORTCUT_CSS;
  document.head.appendChild(_feedbackCss);
}
export function toast(msg, ms = 3200, kind = 'info'){
  ensureFeedbackCss();
  /* 防误用：第二参给了非数字（有人会顺手写成 toast(msg,'busy')）⇒ 回默认时长，
     否则 'busy' > 0 为假会变成"常驻"，跟调用者的意图正好相反。 */
  if (typeof ms !== 'number' || Number.isNaN(ms)) ms = 3200;
  if (!_toastEl){
    _toastEl = document.createElement('div');
    _toastEl.id = 'ux-toast';
    _toastEl.setAttribute('role', 'status');
    _toastEl.setAttribute('aria-live', 'polite');
    /* polish12 · A2 追加：入场从上方 6px 落下；MOTION.reduced 时不位移。定格位置仍是 translateX(-50%)，跟原来一样 */
    _toastEl.style.cssText = 'position:fixed;top:16px;left:50%;transform:' + TOAST_OFF + ';max-width:min(520px,86vw);' +
      /* polish11 · T1：跟面板同一套主题令牌（白天值 = 旧硬编码，夜间由 12-env 翻成深玻璃）。
         用 var() 而不是重复写死，是为了夜里 toast 不再闪一块亮米白。 */
      'padding:8px 16px;background:var(--ui-surface,rgba(252,248,238,.93));backdrop-filter:blur(10px);-webkit-backdrop-filter:blur(10px);' +
      'color:var(--ui-ink,#302c25);border:1px solid var(--ui-line-soft,rgba(138,122,95,.32));border-radius:6px;' + (TOASTFX ? 'z-index:var(--z-toast,14);' : 'z-index:14;') + 'pointer-events:none;' +
      /* 字体跟面板同一套宋体栈（继承 body），不再单独写通用 serif；?toastfx=0 回旧的 font:13px/1.6 serif */
      (TOASTFX ? 'font-size:13px;line-height:1.6;font-family:inherit;' : 'font:13px/1.6 serif;') + 'box-shadow:0 8px 24px rgba(24,20,14,.22);' +
      (MOTION.reduced ? 'opacity:0' : (TOASTFX ? 'transition:opacity .3s,transform .3s;opacity:0' : 'transition:opacity .3s;opacity:0'));
    document.body.appendChild(_toastEl);
  }
  if (!TOASTQ){ showToast(msg, ms, kind); return; }   // ?toastq=0：逐字回到旧的"后来者直接覆盖"
  /* polish12 · A2 队列规则（为什么：旧版后一条立刻盖掉前一条，连发时前一条一闪就没；
     busy 期间来一条 info 会把"正在钤印…"冲掉，用户以为卡死）：
     ① 同文案同 kind 正在显示 ⇒ 只续时，不重闪；
     ② 当前是 busy/error 且仍在显示，新来的是 info ⇒ 排队，等它结束再出（done/error/busy 可直接顶替，done 本来就是 busy 的收尾）；
     ③ 当前一条显示不足 TOAST_MIN ⇒ 新一条排队，保证连发两条都看得见；
     ④ busy 常驻改成 8s 兜底，防调用方忘了发 done 导致永远挂着。
     #ux-toast 仍只有一个节点，队列只存文案。 */
  if (ms <= 0 && kind === 'busy') ms = BUSY_CAP;
  const now = performance.now();
  const live = _cur && _toastEl.style.opacity === '1';
  if (live && _cur.msg === msg && _cur.kind === kind){ armHide(ms); return; }
  /* hint 的排队优先级与 info 相同 */
  const soft = kind === 'info' || kind === 'hint';
  if (live && (_cur.kind === 'busy' || _cur.kind === 'error') && soft){ enqueue(msg, ms, kind); return; }
  if (live && soft && now - _cur.at < TOAST_MIN){ enqueue(msg, ms, kind); return; }
  showToast(msg, ms, kind);
}
const TOASTQ = !/[?&]toastq=0(?:&|#|$)/.test((() => { try { return location.search; } catch { return ''; } })());
const TOAST_MIN = 1200, BUSY_CAP = 8000;
let _cur = null, _queue = [], _qTimer = 0;
function enqueue(msg, ms, kind){
  if (_queue.some(q => q.msg === msg && q.kind === kind)) return;   // 队里去重
  _queue.push({ msg, ms, kind });
  if (_queue.length > 3) _queue.shift();                           // 只留最近 3 条，防刷屏
  // info 排在 busy/error 后面时不定时出队，等 armHide 收尾时再出；否则到 TOAST_MIN 就出
  if (!_qTimer && _cur && _cur.kind !== 'busy' && _cur.kind !== 'error'){
    _qTimer = setTimeout(drain, Math.max(0, TOAST_MIN - (performance.now() - _cur.at)));
  }
}
function drain(){
  _qTimer = 0;
  const n = _queue.shift();
  if (n) showToast(n.msg, n.ms, n.kind);
}
function armHide(ms){
  clearTimeout(_toastTimer);
  _toastTimer = ms > 0 ? setTimeout(() => {
    if (_toastEl){ _toastEl.style.opacity = '0'; _toastEl.style.transform = TOAST_OFF; }   // 复位，下次入场才有位移
    if (TOASTQ && _queue.length) drain();
  }, ms) : 0;
}
function showToast(msg, ms, kind){
  clearTimeout(_qTimer); _qTimer = 0;
  _toastEl.textContent = msg;
  _toastEl.dataset.kind = kind;
  /* polish12 · 修首条无入场动画：元素刚 append、起始值(opacity:0/上移 6px)还没被浏览器算过，
     同一帧直接写定格值 ⇒ 过渡没有"起点"，直接跳到终点。读一次 offsetHeight 逼它先排一次版。
     reduced 时 TOAST_OFF 本就等于定格位置，不会产生位移 */
  void _toastEl.offsetHeight;
  _toastEl.style.opacity = '1';
  _toastEl.style.transform = 'translateX(-50%)';
  _cur = { msg, kind, at: performance.now() };
  armHide(ms);
  if (TOASTQ && _queue.length && kind !== 'busy' && kind !== 'error') _qTimer = setTimeout(drain, TOAST_MIN);
}

/* ── ⑤′ 反馈出口（polish11 · T3.2）──
   所有"操作 → 回执"补点都调这一个函数，不各自造壳（计划书 §1 原则 3）。
   逃生口 ?feedback=0：整层新反馈静默（既有两参数 toast 调用不受影响）。
   ⚠️ 不按 PROBE_DRIVEN 关：新探针 probe/feedback-guard.mjs 恰恰要在 webdriver 下看到它。 */
export function feedback(msg, kind = 'info'){
  let search = '';
  try { search = location.search; } catch { search = ''; }
  if (/[?&]feedback=0(?:&|#|$)/.test(search)) return;
  toast(msg, kind === 'busy' ? 0 : undefined, kind);
}

/* 以下 SHORTCUT_CSS（原 11c-ux.js L468–486）随 ensureFeedbackCss 的注入表一起搬来：速查浮层的 class 样式与 toast 共用 <style id="ux-feedback-css">。 */
/* polish12 · A8：速查/闲章内联样式收成 class + 局部令牌（白天值逐个等于原内联值）。
   为什么：内联样式夜间主题够不着、也没法按 (hover:none) 放大；触屏 input 16px 防 iOS 聚焦自动缩放，按钮 44px 命中区。 */
const SHORTCUT_CSS =
  '#ux-shortcuts{--ux-ink:#262119;--ux-ink-mute:#7a6d59;--ux-kbd-ink:#3b3124;--ux-kbd-bg:rgba(96,72,48,.10);--ux-kbd-bd:rgba(96,72,48,.22);' +
  '--ux-rule:rgba(138,122,95,.18);--ux-rule-2:rgba(138,122,95,.28);--ux-input-bd:rgba(96,72,48,.32);--ux-input-bg:rgba(255,253,247,.9);' +
  '--ux-input-fg:#302c25;--ux-red:#B23A2E;--ux-red-bd:rgba(178,58,46,.45);--ux-paper:#f5f2ea;--ux-paper-2:#f7f2e7}' +
  '.ux-sc-row{display:flex;justify-content:space-between;gap:14px;padding:3px 0;border-bottom:1px dashed var(--ux-rule)}' +
  '.ux-sc-kbd{font:11.5px/1.4 ui-monospace,Consolas,monospace;padding:1px 6px;border-radius:4px;background:var(--ux-kbd-bg);border:1px solid var(--ux-kbd-bd);color:var(--ux-kbd-ink);white-space:nowrap}' +
  '.ux-seal{margin-top:10px;padding-top:8px;border-top:1px solid var(--ux-rule-2)}' +
  '.ux-seal-head{display:flex;align-items:center;justify-content:space-between;gap:10px}' +
  '.ux-seal-label{color:var(--ux-ink);letter-spacing:.08em;white-space:nowrap}' +
  '.ux-seal-ctl{display:flex;align-items:center;gap:6px}' +
  '#ux-seal-text{width:6.2em;padding:3px 7px;border-radius:4px;border:1px solid var(--ux-input-bd);background:var(--ux-input-bg);color:var(--ux-input-fg);' +
  'font:14px/1.4 "Songti SC","SimSun","Noto Serif SC",serif;letter-spacing:.12em}' +
  '[data-seal-style]{padding:3px 8px;border-radius:4px;border:1px solid var(--ux-red-bd);background:var(--ux-red);color:var(--ux-paper);' +
  'font-size:12px;line-height:1.4;font-family:inherit;cursor:pointer;white-space:nowrap}' +
  '[data-seal-style][aria-pressed="true"]{background:var(--ux-paper-2);color:var(--ux-red)}' +
  '#ux-seal-tip{margin-top:3px;font-size:11.5px;color:var(--ux-ink-mute)}' +
  '@media (hover:none){#ux-seal-text{font-size:16px}#ux-shortcuts button{min-height:44px}}';
