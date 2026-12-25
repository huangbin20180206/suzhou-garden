// 11p-postcard-preview.js — 大屏留影浮层 + 明信片实例 + 演示动线 HOOKS（2026-12-25 批一百零六：自 11-loop.js 原样搬出，11-loop 降到 ≤800 行）。
// 依赖经 createFramePreviewApi(ctx) 注入（ctx 用 getter 读 11-loop 活绑定）；返回 showFramePreview / hideFramePreview / PC / 同名包装。
import { createPostcards } from './11e-postcard.js';

export function createFramePreviewApi(ctx){
/* ── 大屏宣纸画框预览浮层（四季四联 / 28帧长曝光）── */
let _frameEl = null, _frameImg = null, _frameTitle = null, _frameSub = null;
function hideFramePreview(){
  if (_frameEl) _frameEl.classList.remove('show');
}
function showFramePreview(url, title, sub){
  if (ctx.PROBE_DRIVEN || !url) return;
  try {
    if (!_frameEl){
      _frameEl = document.createElement('div');
      _frameEl.id = 'demoFrame';
      _frameEl.setAttribute('role', 'dialog');
      _frameEl.setAttribute('aria-label', '宣纸留影预览');
      _frameEl.innerHTML = '<div class="df-card"><img alt="留影预览">' +
        '<div class="df-meta"><div><b></b><span></span></div>' +
        '<div class="df-tip">点击画面或按 Esc 收起</div></div></div>';
      _frameImg = _frameEl.querySelector('img');
      _frameTitle = _frameEl.querySelector('.df-meta b');
      _frameSub = _frameEl.querySelector('.df-meta span');
      _frameEl.addEventListener('click', hideFramePreview);
      addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && _frameEl && _frameEl.classList.contains('show')){
          e.preventDefault();
          e.stopImmediatePropagation();
          hideFramePreview();
        }
      }, true);
      document.body.appendChild(_frameEl);
    }
    _frameImg.src = url;
    _frameTitle.textContent = title || '远香堂 · 留影';
    _frameSub.textContent = sub ? ('　' + sub) : '';
    _frameEl.classList.add('show');
  } catch { /* 无 DOM 环境静默 */ }
}

const PC = createPostcards({ ENV: ctx.ENV, ENV_SEASON: ctx.ENV_SEASON, MIST: ctx.MIST, WIND: ctx.WIND, advanceWindClock: ctx.advanceWindClock, getWindClock: () => ctx.windClock,
  composer: ctx.composer, renderer: ctx.renderer, skyMesh: ctx.skyMesh, rainbowMesh: ctx.rainbowMesh, waterNormalTex: ctx.waterNormalTex, getWaterSurface: () => ctx.waterSurface,
  setEnv: ctx.setEnv, settleEnv: ctx.settleEnv, timeLabelNow: ctx.timeLabelNow, weatherTag: ctx.weatherTag, applyState: ctx.applyState,
  getSeal: () => ctx.currentSeal(),     // 闲章印文（2026-12-07）：URL ?seal= > localStorage > 「云根」，钤印时才读
  /* 反馈出口（2026-12-08 · polish11 T3.3）：11e 零 import，走注入。initUx 在下面才建 UX 并挂
     HOOKS.feedback，所以传**取值闭包**而不是此刻的函数引用（那时它还是 undefined）。 */
  feedback: (msg, kind) => ctx.HOOKS.feedback?.(msg, kind),
  onPreview: showFramePreview });
function postcardData(){ return PC.postcardData(); }
function longExposureData(){ return PC.longExposureData(); }
function queueLongExposurePostcard(){ PC.queueLongExposurePostcard(); }
function seasonsLayout(){ return PC.seasonsLayout(); }
function seasonsPostcardData(){ return PC.seasonsPostcardData(); }
function takeSeasonsPostcard(){ PC.takeSeasonsPostcard(); }
void seasonsLayout;   // 保留同原导出口径（11-loop 不再转发该名）
return { showFramePreview, hideFramePreview, getFrameEl: () => _frameEl, PC, postcardData, longExposureData, queueLongExposurePostcard, seasonsPostcardData, takeSeasonsPostcard };
}

/** 演示动线 HOOKS（原 11-loop 481-582 行）：挂在 ctx.HOOKS 上，点击/走演示时才解引用。 */
export function registerDemoHooks(ctx){
  const { showFramePreview, hideFramePreview, longExposureData, seasonsPostcardData } = ctx;
/* ══ 演示动线 HOOKS（原 11-loop 481-582 行）══ */
/* 演示动线（2026-12-10 · `?demo=1`）：08d 不反向 import 12-env，所以由这里注入两个回调。
   · demoSetEnv：把整站环境（季节/时辰/天气）一次写进去并立刻落位 —— 演示不能等 2.8s 过渡，
     否则 6 秒的停留里有近一半是"正在变色"。
   · demoVisitPhase：第 4 站要等主客坐下喝茶，08d 自己不 import 16-actors（同一条纪律）。 */
/* polish21（2026-12-13 · 12-24 分享）：演示站可再带 doy（指定日子）/ festival（上元灯会）/ fireworks（烟花 + 立刻彩蛋齐射）。
   演示开的烟花记在 _demoFw：换到不放烟花的站、或手动停演示时还回"自动"（force=null，产品缺省）。 */
let _demoFw = false, _demoMeteor = false;
ctx.HOOKS.demoShowFrame = (kind) => {
  if (ctx.PROBE_DRIVEN) return;
  const url = kind === 'long' ? longExposureData() : seasonsPostcardData();
  showFramePreview(url,
    kind === 'long' ? '长曝光 · 光阴留影' : '远香堂 · 四季四联',
    kind === 'long' ? '28 帧实时加性曝光 — 星轨、流萤与水纹凝于一纸' : '同一机位实时连拍 — 春夏秋冬并置一纸');
};
ctx.HOOKS.demoHideFrame = hideFramePreview;
ctx.HOOKS.demoBait = (x = 0, z = 3.0) => {
  try { ctx.spawnRipple(x, z, ctx.frameT, 5, 1.6); ctx.dropBait(x, z, ctx.frameT); } catch { /* */ }
};
ctx.HOOKS.demoSwingKick = () => { try { ctx.actorSwingKick(); } catch { /* */ } };
ctx.HOOKS.demoToggleWalk = () => {
  if (ctx.WALK.state.active) ctx.WALK.end();
  else { if (ctx.DEMO.on) ctx.demoStop(); ctx.VISTA.reset(); ctx.WALK.start(); }
};
let _soundArmDemo = false;
ctx.HOOKS.demoEnsureSound = () => {
  if (ctx.PROBE_DRIVEN) return;
  try { if (/[?&]sound=0(?:&|#|$)/.test(location.search)) return; } catch { /* */ }
  if (ctx.Snd.on && ctx.Snd.ctxState() === 'running') return;
  try {
    if (navigator.userActivation && navigator.userActivation.hasBeenActive){
      if (!ctx.Snd.on) ctx.HOOKS.sound?.();
      else if (ctx.Snd.ctxState() !== 'running'){ ctx.HOOKS.sound?.(); ctx.HOOKS.sound?.(); }
      if (ctx.Snd.on && ctx.Snd.ctxState() === 'running') return;
    }
  } catch { /* */ }
  if (_soundArmDemo) return;
  _soundArmDemo = true;
  const arm = (e) => {
    const onBtn = e.target && e.target.closest && e.target.closest('[data-act="sound"]');
    const isM = e.type === 'keydown' && (e.key === 'm' || e.key === 'M');
    removeEventListener('pointerup', arm, true);
    removeEventListener('keydown', arm, true);
    _soundArmDemo = false;
    if (onBtn || isM) return;
    if (!ctx.Snd.on) ctx.HOOKS.sound?.();
    else if (ctx.Snd.ctxState() !== 'running'){ ctx.HOOKS.sound?.(); ctx.HOOKS.sound?.(); }
    const b = document.querySelector('#env button[data-act="sound"]');
    if (b){ b.classList.toggle('on', !!ctx.Snd.on); b.setAttribute('aria-pressed', ctx.Snd.on ? 'true' : 'false'); }
  };
  addEventListener('pointerup', arm, true);
  addEventListener('keydown', arm, true);
};

ctx.HOOKS.demoSetEnv = (s) => {
  try {
    if (_demoFw && !s.fireworks){ ctx.setFireworksForce(null); _demoFw = false; }
    if (_demoMeteor && !s.meteor){ ctx.setMeteorsForce(null); _demoMeteor = false; }
    /* 一次 applyState（via 'demo'）：季节回执不弹（演示里一闪而过的"冬：暴雨不可用"是噪声），收灯会的策略同 api。
       顺序语义同旧的三次 setEnv：season → doy（给了 doy 以 doy 为准）→ time/hour → weather。 */
    const want = {};
    if (s.season) want.season = s.season;
    if (Number.isFinite(s.doy)) want.doy = s.doy;
    if (s.time) want.time = s.time;
    if (Number.isFinite(s.hour)) want.hour = s.hour;
    if (s.weather) want.weather = s.weather;
    if (Object.keys(want).length) ctx.applyState(want, { via: 'demo' });
    if (s.festival) ctx.toggleFestival(true);         // 灯会自己切夜、冬天拨到上元（2/20 望月）
    ctx.settleEnv();                                  // 立刻落位，不等插值
    if (s.fireworks){ ctx.setFireworksForce(true); ctx.fireworksFinaleNow(); _demoFw = true; }
    if (s.meteor){ ctx.setMeteorsForce(true); _demoMeteor = true; }
    /* 回读校验（2026-12-10）：天气/季节有互斥规则（见 12a 的 WEATHER_RULES）与非法值兜底
       （applyState 里 weatherAllowed 不合法 ⇒ 静默回 clear）。演示站配错时会**安静地**少一个效果，
       所以这里回读一次：对不上就在控制台喊一声，别让讲的人到现场才发现"雨没下"。
       （实测踩过：`weather:'rain'` 不是合法值 —— 表里叫 drizzle / storm，于是整站是晴的。） */
    if (s.weather && ctx.ENV.weather !== s.weather){
      console.warn('[demo] 天气没落地：要 ' + s.weather + '，实际 ' + ctx.ENV.weather +
                   '（互斥规则或非法值，见 12a-presets WEATHER_RULES）');
    }
  } catch (e) { console.warn('[demo] 环境切换失败：', e); }
};
/* 光阴流转（polish21）：演示站里按帧推进日子，短过渡（dur）让花木连续地长，不逐日跳。 */
ctx.HOOKS.demoSetDoy = (doy, dur = 0.25) => {
  try { ctx.setShadowLapse(true); ctx.applyState({ doy }, { via: 'demo', dur }); } catch { /* 拨不动不拦演示 */ }
};
ctx.HOOKS.demoSetHour = (hour, dur = 0.16) => {
  try { ctx.setShadowLapse(true); ctx.applyState({ hour }, { via: 'demo', dur }); } catch { /* */ }
};
/* 光阴流转一站走完 / 演示停下：关节流并补一张当前日子的阴影（polish22）。 */
ctx.HOOKS.demoLapseEnd = () => { try { ctx.setShadowLapse(false); } catch { /* 不拦 */ } };
/* 手动停演示：演示开的烟花 / 灯会 / 流星 / 推演 / 画框收掉（演完自然结束时保留终章的烟花，让画面停在高潮上）。 */
ctx.HOOKS.demoCleanup = () => {
  try {
    ctx.setRevealStage(0);
    hideFramePreview();
    if (_demoFw){ ctx.setFireworksForce(null); _demoFw = false; }
    if (_demoMeteor){ ctx.setMeteorsForce(null); _demoMeteor = false; }
    if (ctx.ENV.festival) ctx.toggleFestival(false);
  } catch { /* 收不动不拦 */ }
};
ctx.HOOKS.demoVisitPhase = () => {
  try { return ctx.actorVisit().phase || ''; } catch { return ''; }
};

}
