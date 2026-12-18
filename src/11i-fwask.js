// 11i-fwask.js — 2026-12-18 硬化批四十三：自 11-loop.js 原样搬出（逐行原文，函数体与注释逐字节未改；只在 fwAskSubmit / fwAskOpen 两个声明行前加 export）。
// 内容：现场「观众出字」（F 键，2026-12-16 复核 · WOW）—— 原 11-loop.js L705–763 共 59 行：
//   · _fwAskEl（面板单例）/ fwAskClose（收面板 + 失焦）；
//   · fwAskSubmit(raw)：先 fwWordCount 限 4 字、fwWordSanitize 清洗，再 setFireworksWord 写入字形；写入成功才 HOOKS.demoJumpFinale?.()；
//     演示外且烟花没在放时复用面板「烟花」一键开（toggleFireworksScene：补夜/补晴/飞机位；已在放不再 toggle），最后 HOOKS.feedback 提示；
//   · fwAskOpen()：PROBE_DRIVEN 下不建 DOM；懒建 #fwAsk 对话框（输入框 keydown 拦截冒泡、IME 候选回车不算、Esc 关、Enter 提交、超长/空值 setCustomValidity + feedback；input 事件更新 n/4 字数提示；keyup 也拦冒泡）；show 后 setTimeout 聚焦；
//   · HOOKS.fwAsk = fwAskOpen（模块求值时挂上，控制台/门禁可调）；11-loop 的 F 键分支（余部）以同名导入调用 fwAskOpen()。
// 为什么切出去：这一簇只读写自己的面板单例 + HOOKS/DOM，与 11-loop 余部只通过 fwAskOpen（1 处调用）相连；纯注入式片段（不 import 11-loop，无模块级对外状态）。
// 依赖只读：00-config HOOKS、00c-ux fwWordCount/fwWordSanitize、02-scene PROBE_DRIVEN、08-assemble DEMO、12-env fireworksState/toggleFireworksScene、12b-sky setFireworksWord。
import { HOOKS } from './00-config.js';
import { fwWordSanitize, fwWordCount } from './00c-ux.js';
import { PROBE_DRIVEN } from './02-scene.js';
import { DEMO } from './08-assemble.js';
import { fireworksState, toggleFireworksScene } from './12-env.js';
import { setFireworksWord } from './12b-sky.js';

/* 现场「观众出字」（F 键，2026-12-16 复核 · WOW）：请观众说一个词（1~4 字），讲者敲进去回车，下一发烟花就写它。
   中下 AI 认知的观众最大的疑问是"这是不是提前录好的视频"——当场出题、当场写在天上，是最直接的反证。 */
let _fwAskEl = null;
function fwAskClose(){ if (_fwAskEl){ _fwAskEl.classList.remove('show'); _fwAskEl.querySelector('input').blur(); } }
/* 先清洗并确认目标粒子可写，再切幕/开烟花；空值不应触发舞台副作用。 */
export function fwAskSubmit(raw){
  if (fwWordCount(raw) > 4) return null;            // 超长不静默截断（输入框会提示当前字数）
  const w = fwWordSanitize(raw);
  if (!w) return null;
  const accepted = setFireworksWord(w);
  if (!accepted) return null;
  HOOKS.demoJumpFinale?.();
  /* 演示外（2026-12-17 复核）：原来直接 setFireworksForce(true)，白天/雨天会被 _fwOn 否决 —— 提示"下一发烟花"却什么都不放，
     force 还一直挂着，到夜里突然开放（假成功）。改为复用面板「烟花」一键开：缺夜补夜、雨雪补晴、飞看烟花机位。
     已经在放就不再切（toggle 在开着时会关掉）。 */
  if (!DEMO.on && !(fireworksState && fireworksState().on)) toggleFireworksScene();
  HOOKS.feedback?.('下一发烟花：' + accepted, 'done');
  return accepted;
}
export function fwAskOpen(){
  if (PROBE_DRIVEN) return;
  try {
    if (!_fwAskEl){
      _fwAskEl = document.createElement('div'); _fwAskEl.id = 'fwAsk';
      _fwAskEl.setAttribute('role', 'dialog'); _fwAskEl.setAttribute('aria-label', '观众出字');
      _fwAskEl.innerHTML = '<b>请现场观众出一个词</b><input maxlength="8" autocomplete="off" spellcheck="false" aria-label="烟花写的字（1~4 字）"><small>1~4 个字 · 回车放烟花 · Esc 取消</small>';
      const inp = _fwAskEl.querySelector('input');
      inp.addEventListener('keydown', (e) => {
        e.stopPropagation();                       // 打字时别触发园子的快捷键（t/y/m/方向键…）
        if (e.isComposing || e.keyCode === 229) return;   // 中文输入法候选中的回车不算
        if (e.key === 'Escape'){ e.preventDefault(); fwAskClose(); }
        else if (e.key === 'Enter'){
          e.preventDefault();
          const w = fwAskSubmit(inp.value);
          if (w) fwAskClose();
          else {
            const n = fwWordCount(inp.value);
            const msg = n > 4 ? `至多 4 个字（现在 ${n} 个）` : '请输入 1~4 个字';
            inp.setCustomValidity(msg); HOOKS.feedback?.(msg, 'info');
          }
        }
      });
      const tip = _fwAskEl.querySelector('small');
      inp.addEventListener('input', () => {
        inp.setCustomValidity('');
        const n = fwWordCount(inp.value);
        tip.textContent = `${n}/4 字` + (n > 4 ? ' · 多了' : '') + ' · 回车放烟花 · Esc 取消';
      });
      inp.addEventListener('keyup', (e) => e.stopPropagation());
      document.body.appendChild(_fwAskEl);
    }
    const inp = _fwAskEl.querySelector('input');
    inp.value = '';
    _fwAskEl.querySelector('small').textContent = '1~4 个字 · 回车放烟花 · Esc 取消';
    _fwAskEl.classList.add('show');
    setTimeout(() => inp.focus(), 0);
  } catch { /* 无 DOM */ }
}
HOOKS.fwAsk = fwAskOpen;
