// 12p-env-controls.js — 12-env 的演示/真实节令控制器（2026-12-25 批一百零五：自 12-env.js 原样搬出）。
// 依赖经 initEnvControls(ctx) 注入（ctx 用 getter 读 12-env 活绑定），返回同名函数供 12-env 转出。
import { HOOKS } from './00-config.js';
import { TOUR, tourStop, gotoViewpoint, introActive, introCancel, cancelCamFly, CAM_FLY, showSeasonCaption, hideCaption } from './08-assemble.js';
import { solarTermLabel, solarTermOf, parseRealSeasonParam } from './12j-solarterm.js';

const envEl = document.getElementById('env');

export function initEnvControls(ctx){
/* ══ 四季自动演示（2026-09-25 · 计划书 Phase 3 第 8 项）══════════════════════
   与 REEL 的时辰流转不同：这里只推进 season，并复用导览机位与字幕。
   默认不自动播放，只由按钮启动；任意手动操作立即停止并恢复控制权。 */
const SEASON_DEMO_ORDER = ['spring', 'summer', 'autumn', 'winter'];
const SEASON_DEMO_SHOTS = ['hall', 'pavilion', 'hero', 'overview'];
const SEASON_DEMO = { on: false, phase: 'idle', idx: 0, hold: 0,
                             flyDur: 7, holdDur: 3.5, history: [] };
function syncSeasonDemoBtn(){
  const b = envEl && envEl.querySelector('[data-act="season-demo"]');
  if (!b) return;
  b.classList.toggle('on', SEASON_DEMO.on);
  b.setAttribute('aria-pressed', SEASON_DEMO.on ? 'true' : 'false');
  b.textContent = SEASON_DEMO.on ? '四季停■' : '四季▸';
}
function stopTourForDemo(){ if (TOUR.on) tourStop(); }
function stopSeasonDemo(reason = 'manual'){
  if (!SEASON_DEMO.on) return false;
  SEASON_DEMO.on = false; SEASON_DEMO.phase = 'idle'; SEASON_DEMO.hold = 0;
  cancelCamFly('season-demo');
  hideCaption('season-demo');
  syncSeasonDemoBtn();
  return true;
}
function enterSeasonDemo(i, flyDur = SEASON_DEMO.flyDur){
  const idx = ((i % SEASON_DEMO_ORDER.length) + SEASON_DEMO_ORDER.length) % SEASON_DEMO_ORDER.length;
  const season = SEASON_DEMO_ORDER[idx];
  SEASON_DEMO.idx = idx; SEASON_DEMO.phase = 'flying';
  SEASON_DEMO.history.push(season);
  ctx.applyState({ season }, { via: 'demo' });
  showSeasonCaption(season);
  gotoViewpoint(SEASON_DEMO_SHOTS[idx], flyDur, 'season-demo');
  syncSeasonDemoBtn();
}
function startSeasonDemo(opts = {}){
  const flyDur = Number.isFinite(opts.flyDur) ? Math.max(0.01, opts.flyDur) : SEASON_DEMO.flyDur;
  const holdDur = Number.isFinite(opts.holdDur) ? Math.max(0, opts.holdDur) : SEASON_DEMO.holdDur;
  SEASON_DEMO.flyDur = flyDur; SEASON_DEMO.holdDur = holdDur;
  if (ctx.REEL.on) ctx.toggleReel();
  stopTourForDemo();
  if (introActive()) introCancel();
  cancelCamFly();
  if (envEl.classList.contains('expanded')){
    const toggle = envEl.querySelector('.drawer-toggle');
    if (toggle) toggle.click();
  }
  SEASON_DEMO.on = true; SEASON_DEMO.history = []; SEASON_DEMO.hold = holdDur;
  enterSeasonDemo(0, flyDur);
  return true;
}
function toggleSeasonDemo(){ return SEASON_DEMO.on ? (stopSeasonDemo('button'), false) : startSeasonDemo(); }
function advanceSeasonDemo(dt){
  if (!SEASON_DEMO.on) return;
  if (CAM_FLY.on && CAM_FLY.owner === 'season-demo') return;
  if (SEASON_DEMO.phase === 'flying') SEASON_DEMO.phase = 'holding';
  SEASON_DEMO.hold -= dt;
  if (SEASON_DEMO.hold <= 0) enterSeasonDemo(SEASON_DEMO.idx + 1, SEASON_DEMO.flyDur);
}
/* polish12 · A4：被接管时说一句，否则用户不知道演示为什么停了 */
function seasonDemoUserTakeover(){ if (SEASON_DEMO.on) HOOKS.feedback?.('已停止四季演示'); stopSeasonDemo('user'); }
function seasonDemoState(){
  return { ...SEASON_DEMO, history: SEASON_DEMO.history.slice() };
}
function seasonDemoCaption(){
  const el = document.getElementById('caption');
  return { shown: !!(el && el.classList.contains('show')),
           title: el && el.querySelector('b') ? el.querySelector('b').textContent : '',
           text: el && el.querySelector('span') ? el.querySelector('span').textContent : '',
           season: ctx.ENV.season };
}

return { SEASON_DEMO, stopSeasonDemo, startSeasonDemo, toggleSeasonDemo, advanceSeasonDemo, seasonDemoUserTakeover, seasonDemoState, seasonDemoCaption };
}

export function initEnvRealSeason(ctx){
/* 跟随真实节令（说明见 REAL_SEASON 定义处）：开关、落景、HUD 小字、跨日刷新。 */
function realSeasonNow(){ return ctx.REAL_SEASON.date || new Date(); }
function syncRealSeasonUI(){
  const cb = document.getElementById('realSeason');
  if (cb) cb.checked = ctx.REAL_SEASON.on;
  document.body.classList.toggle('real-season', ctx.REAL_SEASON.on);
  const el = document.getElementById('hud-jieqi');
  if (el) el.textContent = ctx.REAL_SEASON.on && ctx.REAL_SEASON.st ? solarTermLabel(ctx.REAL_SEASON.st) : '';
}
/* 按"今天"落景：season 由 applyState 在节令模式下按四立从 doy 反推（REAL_SEASON.on 必须先置 true）。 */
function applyRealSeason(opts = {}){
  if (!ctx.REAL_SEASON.on) return false;
  ctx.REAL_SEASON.st = solarTermOf(realSeasonNow());
  const changed = ctx.applyState({ doy: ctx.REAL_SEASON.st.doy }, { via: 'real', dur: opts.dur });
  if (opts.settle) ctx.settleEnv();
  syncRealSeasonUI();
  return changed;
}
function setRealSeason(on, opts = {}){
  ctx.REAL_SEASON.on = !!on;
  if (opts.persist !== false){ try { localStorage.setItem(ctx.REAL_SEASON.key, on ? '1' : '0'); } catch { /* 隐私模式 */ } }
  clearInterval(ctx.REAL_SEASON.timer); ctx.REAL_SEASON.timer = 0;
  if (ctx.REAL_SEASON.on){
    if (opts.apply !== false) applyRealSeason(opts);
    /* 跨日（页面开过夜）：十分钟看一次日期，换日了才落景（同一天 applyState 同值早退，零开销）。 */
    if (!ctx.REAL_SEASON.date) ctx.REAL_SEASON.timer = setInterval(() => {
      const st = solarTermOf(new Date());
      if (!ctx.REAL_SEASON.st || st.doy !== ctx.REAL_SEASON.st.doy) applyRealSeason();
    }, 600000);
  } else if (opts.apply !== false){
    /* 关 = 回到当前季节的代表日（与按一下该季按钮同一画面），不留一个"非代表日"的半状态。 */
    ctx.applyState({ season: ctx.ENV.season }, { via: 'api' });
  }
  syncRealSeasonUI();
  return ctx.REAL_SEASON.on;
}
const realSeasonState = () => ({ on: ctx.REAL_SEASON.on, pinned: !!ctx.REAL_SEASON.date,
  term: ctx.REAL_SEASON.st && ctx.REAL_SEASON.st.name, hou: ctx.REAL_SEASON.st && ctx.REAL_SEASON.st.hou,
  label: ctx.REAL_SEASON.st ? solarTermLabel(ctx.REAL_SEASON.st) : '', season: ctx.ENV.season, doy: ctx.ENV.doy });
/* 开园时调用（11-loop 收层后、分享链接落景之前）：URL 优先，其次 localStorage。分享链接若带季节会随后接管。 */
function realSeasonBoot(){
  let p = { on: null, date: null };
  try { p = parseRealSeasonParam(location.search); } catch { /* 无 location */ }
  ctx.REAL_SEASON.date = p.date;
  let on = p.on;
  if (on === null){ try { on = localStorage.getItem(ctx.REAL_SEASON.key) === '1'; } catch { on = false; } }
  if (on) setRealSeason(true, { persist: p.on !== null, settle: true, dur: 0.05 });
  else {
    if (p.on === false){ try { localStorage.setItem(ctx.REAL_SEASON.key, '0'); } catch { /* 隐私模式 */ } }   // ?season=off 也记住
    syncRealSeasonUI();
  }
  return ctx.REAL_SEASON.on;
}

{
  const cb = document.getElementById('realSeason');
  if (cb) cb.addEventListener('change', () => {
    ctx.seasonDemoUserTakeover();
    setRealSeason(cb.checked);
    ctx.syncEnvSoon();
  });
}

return { setRealSeason, realSeasonState, realSeasonBoot };
}
