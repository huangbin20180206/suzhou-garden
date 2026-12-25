// 11c-ux：交互体验批次（2026-11-24 · 第 4 批）的 DOM 接线层。
//
// 判定全部在 00c-ux（纯函数，纯 node 单测）；这里只管"什么时候调、调完怎么落到页面上"：
//   ① 音景偏好：音量 + 开关写 localStorage，下次开园恢复（开关要等第一次手势才兑现）
//   ② 省电降档：getBattery 低电量且未充电 ⇒ 复用 QOS.setMode('performance')（不落盘、不新增档位），提示一次
//   ③ 分享当前景色：留影行「链接」按钮复制带 hash 的链接；开园 / hashchange 时按 hash 恢复
//      —— 季节 / 时辰 / 天气只走 applyState（环境状态的唯一入口），机位只写 camera + controls.target
//   ④ 首访入口小红点：时辰滑杆 / 天气 / 步行 / 明信片 / 音景 + 方印，用过一次就灭、记 localStorage
//   ⑥ 明信片闲章（2026-12-07）：currentSeal() 供 11e 钤印时取印文；「?」速查浮层底部一格输入 + 朱/白切换
//   ⑤ 轻提示 toast：上面 ②③ 共用的一行字，pointer-events:none，不挡任何输入
//
// 依赖方向：11-loop → 本模块 → 12-env / 08d-tour / 02-scene / 00c-ux（这几个都不反向 import 本模块 ⇒ 不成环）。
// Snd / QOS / WALK 住在 11-loop 的闭包里，由 11-loop 调 initUx() 注入（同 11a/11b 的做法）。
// 删掉本文件 + 11-loop 里那几行接线，页面照常跑（只是少了这几项体验），与 11b 同一声明。
import { HOOKS } from './00-config.js';
import { camera, controls, CAM_MIN_DIST, CAM_MIN_POLAR, CAM_MAX_POLAR, PROBE_DRIVEN, QOS_IMMUNE, GPU_TIER_FORCED } from './02-scene.js';
import { ENV, ENV_SEASON, applyState, settleEnv, envEl, REEL, toggleReel, stopSeasonDemo, festivalState, fireworksState } from './12-env.js';
import { ENV_WEATHER } from './12a-presets.js';
import { SEASON_DOY } from './12g-phenology.js';
import { introCancel, cancelCamFly, tourStop, gotoViewpoint } from './08d-tour.js';
import {
  SOUND_PREF_KEY, parseSoundPrefs, serializeSoundPrefs, batteryShouldDowngrade,
  SEEN_KEY, parseSeen, serializeSeen, encodeView, decodeView,
  MOTION, isHelpToggleKey, isZenToggleKey, CURATED_SCENES, findCuratedScene,
  SEAL_KEY, SEAL_DEFAULT, SEAL_MAX, sanitizeSealText, parseSealPrefs, serializeSealPrefs, parseSealParam, resolveSeal,
  VIEWER_ON, TODAY_KEY, HINT_FORCE, HINT_SHOT_MS,
} from './00c-ux.js';

const lsGet = (k) => { try { return localStorage.getItem(k); } catch { return null; } };   // 隐私模式：读不到当没有
const lsSet = (k, v) => { try { localStorage.setItem(k, v); } catch { /* 隐私模式：写不进静默 */ } };

/* ── polish14 · M 线（记得住、带得走）── 总逃生口 ?viewer=0 ⇒ 下面全部不装
   VIEWER_ON / TODAY_KEY 自 polish15 起在 00c-ux（跨模块同名键只留一份） */
const HINT_SHOT_KEY = 'garden.hint.shot.v1', HINT_SND_KEY = 'garden.hint.sound.v1';
const localYmd = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
/* M4：记一条「今日所遇」（同日去重、最多留 6 条，明信片只取前 3） */
function logToday(label){
  if (!VIEWER_ON) return;
  const d = localYmd(new Date());
  let o = null;
  try { o = JSON.parse(lsGet(TODAY_KEY) || 'null'); } catch { o = null; }
  if (!o || o.d !== d || !Array.isArray(o.e)) o = { d, e: [] };
  if (o.e.includes(label) || o.e.length >= 6) return;
  o.e.push(label);
  lsSet(TODAY_KEY, JSON.stringify(o));
}
/* M3 字幕表：只挑小白看得懂的四个节点，其余阶段不出声 */
const VISIT_CAPTION = { carIn: '客至，门房通报', serve: '奉茶待客', tour: '主客同游园中', wave: '送客出门' };

function initViewerM({ Snd }){
  if (!VIEWER_ON) return;
  /* M3 + M4：2Hz 轮询（不进渲染循环）。actorVisit 走动态 import —— 复用 11-loop 已求值的同一模块实例，
     不改 ESM 求值顺序（静态 import 可能把 16-actors 提前求值，动到 actor-replay 的随机数基线）。只读，不写任何演员状态。 */
  let lastPhase = null, actorVisit = null;
  import('./16-actors.js').then(m => { actorVisit = m.actorVisit; }).catch(() => {});
  setInterval(() => {
    if (document.hidden) return;
    try {
      if (actorVisit){
        const ph = actorVisit().phase;
        if (ph !== lastPhase){
          lastPhase = ph;
          /* 门禁（webdriver）不弹字幕：免得盖掉 feedback-guard 等在等的回执文本。
             `?hint=1` 强制放行（polish15）—— 见 00c-ux 的 HINT_FORCE 注释。 */
          if (VISIT_CAPTION[ph] && (!PROBE_DRIVEN || HINT_FORCE)) feedback(VISIT_CAPTION[ph], 'info');
          if (ph === 'offer' || ph === 'tea') logToday('见奉茶');
          if (ph === 'carIn') logToday('迎宾客');
        }
      }
      if (fireworksState().on) logToday('看烟花');
      const w = String(ENV.weather || '');
      if (/rain/.test(w)) logToday('听雨');
      else if (/snow/.test(w)) logToday('赏雪');
    } catch { /* 读不到就当没发生 */ }
  }, 500);
  /* M2 / M5 是定时首次提示：门禁下不弹，免得干扰时序。
     `?hint=1` 强制放行（polish15）：否则这两条在全部门禁里零自动覆盖，坏了没人知道。 */
  if (PROBE_DRIVEN && !HINT_FORCE) return;
  /* M2：停留约 25s 后一次性提示明信片（?hintshoot=<ms> 给门禁压时间，见 00c-ux） */
  if (!lsGet(HINT_SHOT_KEY)){
    setTimeout(() => {
      if (lsGet(HINT_SHOT_KEY)) return;
      lsSet(HINT_SHOT_KEY, '1');
      HOOKS.feedback?.('按 P 或点📷，留一张明信片', 'hint');
    }, HINT_SHOT_MS);
  }
  /* M5：首次交互时音景没开 ⇒ 轻提示一次。延 400ms：让音景存档的"首手势兑现"先跑完；点的就是音景/按 M 则不提示 */
  if (!lsGet(HINT_SND_KEY)){
    const arm = (e) => {
      removeEventListener('pointerup', arm, true);
      removeEventListener('keydown', arm, true);
      const onSoundBtn = e.target && e.target.closest && e.target.closest('[data-act="sound"]');
      const isM = e.type === 'keydown' && (e.key === 'm' || e.key === 'M');
      if (onSoundBtn || isM) return;
      setTimeout(() => {
        if (Snd && Snd.on) return;
        lsSet(HINT_SND_KEY, '1');
        HOOKS.feedback?.('按 M 或点🔊听园', 'hint');
      }, 400);
    };
    addEventListener('pointerup', arm, true);
    addEventListener('keydown', arm, true);
  }
}

/* ── 明信片闲章（2026-12-07）── 每次钤印时现读（URL > 存档 > 「云根」），不缓存：
   用户在浮层里改完印文，下一张明信片立刻生效；判定与清洗全在 00c-ux §14。 */
export function currentSeal(){
  let search = '';
  try { search = location.search; } catch { search = ''; }
  return resolveSeal(parseSealParam(search), parseSealPrefs(lsGet(SEAL_KEY)));
}

/* 硬化批九：⑤ 轻提示 / ⑤′ 反馈出口（FEEDBACK_CSS / ensureFeedbackCss / toast / feedback / 队列，原 L114–240）与随注入表共用的 SHORTCUT_CSS 已整簇搬去 11c-feedback.js；currentSeal 等其余定义留在本文件。门面约束：import 后 export 同一批绑定，不写 export … from。 */
import { toast, feedback, ensureFeedbackCss } from './11c-feedback.js';
export { toast, feedback };

/* ── ⑤″ polish12 · A1：body.guide-on 镜像 #guide.on ──
   为什么在这里做：引导层的开关写在 11-loop（本轮禁改），用 MutationObserver 只盯 #guide 的 class 属性，
   不轮询、不进渲染循环。?zlayers=0 ⇒ 不装观察器，字幕/toast 让位规则自然不生效。 */
function syncGuideClass(){
  let search = '';
  try { search = location.search; } catch { search = ''; }
  if (/[?&]zlayers=0(?:&|#|$)/.test(search)) return;
  const g = document.getElementById('guide');
  if (!g) return;
  const apply = () => document.body.classList.toggle('guide-on', g.classList.contains('on'));
  new MutationObserver(apply).observe(g, { attributes: true, attributeFilter: ['class'] });
  apply();
}

/* ── ① 音景偏好 ── */
function bindSoundPrefs(Snd){
  const stored = lsGet(SOUND_PREF_KEY);
  const p = parseSoundPrefs(stored);
  const el = document.getElementById('sndVol');
  const save = () => lsSet(SOUND_PREF_KEY, serializeSoundPrefs({ vol: Snd.volume, on: Snd.on }));
  /* 有存档才动滑杆：没存过就一位不碰（sound-guard 等门禁的初值口径不变）。
     派发 input 事件 ⇒ 11-loop 的 setVolume 与 12-env 的"已过段填充"两个既有监听一起跟上，不另写一套。 */
  if (stored !== null && el){
    el.value = String(Math.round(p.vol * 100));
    el.dispatchEvent(new Event('input'));
  }
  if (el) el.addEventListener('change', save);
  /* 记得"开着"：AudioContext 必须由用户手势 resume ⇒ 只能等第一次手势再兑现。
     手机上 pointerdown 不算激活手势（Chrome / Safari 都只认 pointerup / touchend / keydown），所以挂 pointerup。
     ⚠️ 第一次手势恰好就是点「音景」按钮 / 按 M ⇒ 让用户自己的那一下说了算（否则这里开、按钮又关）。 */
  if (p.on){
    const arm = (e) => {
      const onSoundBtn = e.target && e.target.closest && e.target.closest('[data-act="sound"]');
      const isM = e.type === 'keydown' && (e.key === 'm' || e.key === 'M');
      removeEventListener('pointerup', arm, true);
      removeEventListener('keydown', arm, true);
      if (onSoundBtn || isM || Snd.on) return;
      HOOKS.sound?.();
      const b = envEl && envEl.querySelector('button[data-act="sound"]');
      if (b){ b.classList.toggle('on', !!Snd.on); b.setAttribute('aria-pressed', Snd.on ? 'true' : 'false'); }
    };
    addEventListener('pointerup', arm, true);
    addEventListener('keydown', arm, true);
  }
  return save;
}

/* ── ② 省电降档 ──
   · 只在"自动"画质下动手：用户自己锁了档（高/均衡/省电）就尊重他的选择。
   · setMode(…, {persist:false})：低电量是一时的，不能把"省电"写进 garden.quality.v1 让下次开园也卡在低档。
   · 插上电源 ⇒ 若用户没再手动改过（存档仍是 auto），回到自动。
   · 门禁（webdriver）/ ?tier= 强制档 / 软件渲染（QOS 免疫）一律不碰。 */
function watchBattery(QOS){
  if (PROBE_DRIVEN || QOS_IMMUNE || GPU_TIER_FORCED) return;
  let nav = null;
  try { nav = navigator; } catch { return; }
  if (!nav || typeof nav.getBattery !== 'function') return;
  nav.getBattery().then((b) => {
    let downgraded = false, told = false;
    const check = () => {
      const low = batteryShouldDowngrade({ level: b.level, charging: b.charging });
      const mode = QOS.state().mode;
      if (low && !downgraded && mode === 'auto'){
        QOS.setMode('performance', { persist:false });
        downgraded = true;
        if (!told){ told = true; toast('电量不足 20%，已自动切到省电画质；接上电源后恢复。'); }
      } else if (downgraded && b.charging === true){
        downgraded = false;
        if (QOS.state().mode === 'performance' && (lsGet('garden.quality.v1') || 'auto') === 'auto'){
          QOS.setMode('auto', { persist:false });
        }
      }
    };
    check();
    b.addEventListener('levelchange', check);
    b.addEventListener('chargingchange', check);
  }).catch(() => { /* 权限策略禁用 / 不支持：静默 */ });
}

/* ── ③ 分享当前景色 ── */
const VIEW_OPTS = { seasons: Object.keys(ENV_SEASON), weathers: Object.keys(ENV_WEATHER) };
export function currentViewHash(walkActive){
  /* 步行态没有 orbit target：取视线前方 2m 当目标（≥ CAM_MIN_DIST 1.6，打开后 OrbitControls 不会把它推远） */
  let tgt;
  if (walkActive){
    const dir = camera.getWorldDirection(camera.position.clone());   // 临时 Vector3（不 new Object3D ⇒ 不吃随机流）
    tgt = [camera.position.x + dir.x * 2, camera.position.y + dir.y * 2, camera.position.z + dir.z * 2];
  } else tgt = controls.target.toArray();
  return encodeView({
    season: ENV.season, hour: ENV.hour, weather: ENV.weather,
    doy: ENV.doy !== SEASON_DOY[ENV.season] ? ENV.doy : undefined,
    cam: camera.position.toArray(), tgt,
  });
}
export function shareUrl(walkActive){
  /* 查询串整段丢掉：?debug=1 / ?tier=low / ?intro=0 这些是分享人自己的调试开关，不该塞给收链接的人。 */
  let base = '';
  try { base = location.href.split(/[?#]/)[0]; } catch { base = ''; }
  return base + '#' + currentViewHash(walkActive);
}
export function copyShareLink(walkActive){
  const url = shareUrl(walkActive);
  const fallback = () => {
    try { window.prompt('复制这条链接，打开即是同一幅景：', url); } catch { /* 无 prompt 的环境 */ }
  };
  try {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function'){
      navigator.clipboard.writeText(url).then(() => toast('已复制当前景色链接'), fallback);
    } else fallback();
  } catch { fallback(); }
  return url;
}
/* 按 hash 恢复。返回是否用上了任何一项（调用方据此决定还放不放开场运镜）。
   ⚠️ 环境三轴只走 applyState（唯一入口：校验、收灯会烟花、PMREM、阴影、UI 同步都在那边），
      再 settleEnv 立刻落位 —— 打开链接要的是"那一幅画"，不是 2.8s 的过渡。
   ⚠️ 任何一步抛错都吞掉：分享参数坏了也绝不能挡开园。 */
export function applySharedView(hash){
  let v = null;
  try { v = decodeView(hash, VIEW_OPTS); } catch { v = null; }
  if (!v) return false;
  try {
    // 有效分享链接是用户接管；先停旧导演，避免它下一帧覆盖刚恢复的时辰/季节/镜头。
    if (REEL.on) toggleReel();
    stopSeasonDemo('share');
    introCancel(); tourStop(); cancelCamFly();
    const next = {};
    if (v.season) next.season = v.season;
    if (v.doy != null) next.doy = v.doy;
    if (v.hour != null) next.hour = v.hour;
    if (v.weather) next.weather = v.weather;
    if (Object.keys(next).length){ applyState(next, { via:'ui' }); settleEnv(); }
    if (v.cam){
      HOOKS.walkExit?.();
      /* OrbitControls 没有公开的惯性清除 API。dampingFactor=1 的一次 update 会完整消化并归零
         私有旋转/平移增量；随后再写目标姿态并 update，分享不会被上一段触摸拖动推走。 */
      const damping = controls.dampingFactor;
      try {
        controls.dampingFactor = 1; controls.update();
        camera.position.fromArray(v.cam);
        controls.target.fromArray(v.tgt);
        /* 步行相机能仰视，而默认 orbit 上限不允许相机低于目标点；只把边界扩到该分享角度，
           仍保留原边界，并让 resetCamera 恢复默认范围。 */
        const d = camera.position.distanceTo(controls.target);
        controls.minDistance = Math.min(CAM_MIN_DIST, Math.max(0.2, d * 0.95));
        const polar = Math.acos(Math.max(-1, Math.min(1, (v.cam[1] - v.tgt[1]) / d)));
        controls.minPolarAngle = Math.min(CAM_MIN_POLAR, polar);
        controls.maxPolarAngle = Math.max(CAM_MAX_POLAR, polar);
        controls.update();
      } finally { controls.dampingFactor = damping; }
    }
    return true;
  } catch (e){
    console.warn('[分享] 链接参数未能恢复，按默认开园：', e && e.message);
    return false;
  }
}

/* ── ④ 首访入口小红点 ──
   引导（11-loop GUIDE_STEPS）只讲了转视角 / 换天时 / 巡游明信片，时辰滑杆、天气、步行、音景都没点到。
   不加新弹窗：给这几个入口各点一个 7px 小红点（::after 绝对定位 ⇒ 不改任何元素的尺寸与位置，
   布局门 / 1440 导览行宽量不到它），用过一次就灭，记 localStorage。方印上也点一个（面板默认收起，
   不点它新用户看不到里面的点），展开过一次就灭。
   门禁（webdriver）不点：像素门会把红点采进画面（与引导"探针下不自动弹"同一条理由）。 */
const FRESH_CSS = '#env .ux-new{position:relative}' +
  '#env .ux-new::after{content:"";position:absolute;top:-3px;right:-3px;width:7px;height:7px;' +
  'border-radius:50%;background:#C8102E;box-shadow:0 0 0 1.5px #fffbee;pointer-events:none}';
function initFreshDots(){
  if (PROBE_DRIVEN || !envEl) return;
  const seen = parseSeen(lsGet(SEEN_KEY));
  const targets = {
    drawer: () => envEl.querySelector('.drawer-toggle'),
    hour:   () => document.getElementById('hourSlider')?.closest('.row')?.querySelector('.lbl'),
    weather:() => envEl.querySelector('button[data-axis="weather"]')?.closest('.row')?.querySelector('.lbl'),
    walk:   () => envEl.querySelector('button[data-act="walk"]'),
    shot:   () => envEl.querySelector('button[data-act="shot"]'),
    sound:  () => envEl.querySelector('button[data-act="sound"]'),
  };
  const todo = Object.keys(targets).filter(k => !seen.has(k));
  if (!todo.length) return;
  const st = document.createElement('style');
  st.id = 'ux-fresh-css';
  st.textContent = FRESH_CSS;
  document.head.appendChild(st);
  for (const k of todo) targets[k]()?.classList.add('ux-new');
  const mark = (k) => {
    if (seen.has(k)) return;
    seen.add(k);
    targets[k]()?.classList.remove('ux-new');
    lsSet(SEEN_KEY, serializeSeen(seen));
  };
  /* 捕获阶段、只读不拦：标记"用过"不能改变任何既有点击语义 */
  envEl.addEventListener('click', (e) => {
    const b = e.target.closest && e.target.closest('button');
    if (!b) return;
    if (b.classList.contains('drawer-toggle')) mark('drawer');
    else if (b.dataset.axis === 'weather') mark('weather');
    else if (b.dataset.act === 'walk' || b.dataset.act === 'shot' || b.dataset.act === 'sound') mark(b.dataset.act);
  }, true);
  document.getElementById('hourSlider')?.addEventListener('input', () => mark('hour'));
}

/* ── ⑥ 快捷键速查浮层（按 ? 切换，不占主面板尺寸）────────────────────────────── */
const SHORTCUT_ITEMS = [
  ['WASD / 方向键', '漫游行走'],
  ['1~4 / QWER', '时段 / 四季'],
  ['T / Z', '巡游 / 下一机位'],
  ['L / Y', '时光流转 / 四季演示'],
  ['C / M', '珠帘卷放 / 音景开关'],
  ['X / P', '偶得一景 / 留影明信片'],
  ['D / V / B / N', '灯会 / 烟花 / 虹桥 / 鱼趣'],
  ['U', '纯净观景模式'],
  /* 2026-12-02 补齐：以下键早已生效（src/12-env.js 键盘分发），但速查表一直没列，等于"藏起来的功能"。 */
  ['5~9', '五个导览机位'],
  [', / . / \' / /', '红梅 / 腊梅 / 厩内 / 马厩'],
  [';', '流星雨'],
  ['Shift + 1~4', '画质 自动 / 高 / 均衡 / 性能'],
  ['?', '打开 / 收起本表'],
  ['0 / Home', '重置视角'],
  ['Esc', '收起浮层 / 退出漫游或纯净'],
];
/* ── ⑥′ 明信片闲章设置（2026-12-07）：挂在「?」速查浮层底部 ──
   为什么放这里而不是 #env 留影行：留影行在 1440 宽屏下已贴着"不换行"的边（mobile-panel-guard 宽屏对照），
   而且 #env 的按钮 / 滑杆有命中区、图标、aria-pressed 一串门禁；速查浮层是运行期建的对话框，
   右上「佳境」条的「?」与 ? 键都能打开（手机也够得着），加一格不碰任何既有面板尺寸。
   占位符是当前生效印文；留空 = 回落「云根」。输入框 maxlength 只是挡手，真清洗在 sanitizeSealText。
   ⚠️ 键盘：12-env / 11a-walk / isHelpToggleKey 都已对 INPUT 焦点放行，在框里打字不会切天气、不触发快捷键。 */
const SEAL_ROW_HTML =
  '<div data-ux-seal class="ux-seal">' +
  '<div class="ux-seal-head">' +
  '<label for="ux-seal-text" class="ux-seal-label">明信片闲章</label>' +
  '<span class="ux-seal-ctl">' +
  '<input id="ux-seal-text" type="text" maxlength="' + (SEAL_MAX * 2) + '" autocomplete="off" spellcheck="false" ' +
  'aria-describedby="ux-seal-tip">' +
  '<button type="button" data-seal-style aria-pressed="false" title="朱文 / 白文切换">白文</button>' +
  '</span></div>' +
  '<div id="ux-seal-tip">1~' + SEAL_MAX +
  ' 个汉字（或字母），留空用「' + SEAL_DEFAULT + '」；网址加 ?seal=印文 亦可</div></div>';
function bindSealRow(root){
  const input = root.querySelector('#ux-seal-text');
  const btn = root.querySelector('[data-seal-style]');
  if (!input || !btn) return;
  const stored = parseSealPrefs(lsGet(SEAL_KEY));
  let style = stored.style;
  input.value = stored.text;
  const paint = () => {
    const zhu = style === 'zhu';
    btn.textContent = zhu ? '朱文' : '白文';
    btn.setAttribute('aria-pressed', zhu ? 'true' : 'false');
    // polish12 · A8：朱/白配色改由 [aria-pressed] 选择器给（见 SHORTCUT_CSS），不再写内联色
    input.placeholder = currentSeal().text;      // 占位 = 此刻真正会钤上的字（含 URL 覆盖）
  };
  const save = () => {
    const t = sanitizeSealText(input.value);
    lsSet(SEAL_KEY, serializeSealPrefs({ text: t, style }));
    paint();
    return t;
  };
  /* 输入法组合中不清洗（否则拼音字母会被当成拉丁字母留下、候选还没上屏就被截断）；
     失焦 / 回车时把框里的值规整成清洗后的样子，用户看得见实际会刻上的字。 */
  input.addEventListener('input', (e) => { if (!e.isComposing) save(); });
  input.addEventListener('compositionend', save);
  const commit = () => {
    const t = save();
    if (input.value !== t) input.value = t;
  };
  input.addEventListener('change', commit);
  input.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.isComposing){ e.preventDefault(); commit(); input.blur(); } });
  btn.addEventListener('click', () => { style = style === 'zhu' ? 'bai' : 'zhu'; save(); });
  paint();
}
function initShortcutsOverlay(){
  if (PROBE_DRIVEN) return () => {};
  let el = null;
  const isOpen = () => !!(el && !el.hidden);
  const close = () => {
    if (!el || el.hidden) return;
    el.hidden = true;
    el.style.opacity = '0';
  };
  const ensure = () => {
    if (el) return el;
    ensureFeedbackCss();   // polish12 · A8：速查的 class 样式与 toast 同一张注入表，可能先于任何 toast 打开
    el = document.createElement('div');
    el.id = 'ux-shortcuts';
    el.setAttribute('role', 'dialog');
    el.setAttribute('aria-label', '游园快捷键');
    el.hidden = true;
    el.style.cssText =
      'position:fixed;left:50%;top:50%;transform:translate(-50%,-50%);width:min(360px,88vw);' +
      /* 表变长后横屏手机（高 390px）会顶出屏：限高 + 内部滚动 */
      'max-height:calc(100vh - 32px);overflow-y:auto;' +
      'padding:16px 20px;background:var(--ui-surface,rgba(252,248,238,.95));backdrop-filter:blur(12px);-webkit-backdrop-filter:blur(12px);' +
      'color:var(--ui-ink,#302c25);border:1px solid var(--ui-line-soft,rgba(138,122,95,.34));border-radius:8px;z-index:15;' +
      'font:13px/1.75 "Songti SC","SimSun","Noto Serif SC",serif;box-shadow:0 12px 34px rgba(24,20,14,.28);' +
      (MOTION.reduced ? 'opacity:0' : 'transition:opacity .2s;opacity:0');
    const rows = SHORTCUT_ITEMS.map(([k, desc]) =>
      '<div class="ux-sc-row"><kbd class="ux-sc-kbd">' + k + '</kbd>' +
      '<span style="color:#463e32">' + desc + '</span></div>'
    ).join('');
    el.innerHTML =
      '<div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:8px">' +
      '<b style="font-size:15px;letter-spacing:.14em;color:#262119">游园快捷键</b>' +
      '<button type="button" aria-label="关闭快捷键说明" style="width:28px;height:28px;border:none;background:transparent;' +
      'color:#8a7a5f;font-size:16px;line-height:1;cursor:pointer">✕</button></div>' +
      rows + SEAL_ROW_HTML +
      '<div style="margin-top:8px;font-size:11.5px;color:#7a6d59;text-align:right">按 ? 切换显示</div>';
    el.querySelector('button').addEventListener('click', close);
    bindSealRow(el);
    document.body.appendChild(el);
    return el;
  };
  const toggle = () => {
    const card = ensure();
    if (!card.hidden){ close(); return; }
    card.hidden = false;
    requestAnimationFrame(() => { if (card && !card.hidden) card.style.opacity = '1'; });
  };
  addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && isOpen()){
      e.preventDefault();
      e.stopImmediatePropagation();
      close();
      return;
    }
    if (isHelpToggleKey(e)){
      e.preventDefault();
      toggle();
    }
  }, true);
  addEventListener('pointerdown', (e) => {
    if (isOpen() && el && !el.contains(e.target)) close();
  }, true);
  return toggle;
}

/* ── ⑦ 右上角「佳境」速览条 + 纯净观景模式（仅终端用户，门禁下跳过）──────────── */
const SCENE_BAR_CSS =
  '#ux-scenes{position:fixed;top:18px;right:20px;z-index:9;display:flex;align-items:center;flex-wrap:wrap;gap:4px;' +
  'max-width:min(760px,calc(100vw - 220px));padding:5px 8px;background:var(--ui-surface,rgba(252,248,238,.86));' +
  'backdrop-filter:blur(10px);-webkit-backdrop-filter:blur(10px);border:1px solid var(--ui-line-soft,rgba(138,122,95,.32));' +
  'border-radius:8px;box-shadow:0 6px 20px rgba(24,20,14,.20);font:12px/1.2 "Songti SC","SimSun","Noto Serif SC",serif;' +
  'color:var(--ui-ink,#302c25);user-select:none;transition:opacity .35s ease,transform .35s ease}' +
  '#ux-scenes .ux-sb-body{display:flex;align-items:center;flex-wrap:wrap;gap:3px}' +
  '#ux-scenes.collapsed .ux-sb-body{display:none}' +
  '#ux-scenes .ux-sb-sep{width:1px;height:14px;background:var(--ui-line-wash,rgba(96,72,48,.24));margin:0 3px}' +
  '#ux-scenes button{font:inherit;padding:5px 9px;border-radius:5px;border:1px solid transparent;' +
  'background:transparent;color:var(--ui-ink,#302c25);cursor:pointer;white-space:nowrap;' +
  'transition:background .18s ease,color .18s ease,border-color .18s ease}' +
  '#ux-scenes button:hover{background:var(--ui-line-wash,rgba(96,72,48,.12))}' +
  '#ux-scenes button.on{background:var(--ui-on-bg,#282c2a);color:var(--ui-on-fg,#faf5e8);border-color:rgba(240,228,200,.35)}' +
  '#ux-scenes .ux-sb-toggle{font-weight:600;letter-spacing:.1em;display:inline-flex;align-items:center;gap:5px}' +
  '#ux-scenes .ux-sb-toggle::before{content:"";width:6px;height:6px;border-radius:50%;background:#b84434}' +
  '#ux-zen-exit{position:fixed;right:18px;bottom:18px;z-index:14;display:none;padding:7px 14px;border-radius:999px;' +
  'background:rgba(20,22,26,.68);color:#f3efe5;border:1px solid rgba(240,228,200,.28);' +
  'backdrop-filter:blur(8px);-webkit-backdrop-filter:blur(8px);cursor:pointer;' +
  'font:12px/1.2 "Songti SC","SimSun","Noto Serif SC",serif;box-shadow:0 4px 14px rgba(0,0,0,.28)}' +
  '#ux-zen-exit:hover{background:rgba(20,22,26,.86)}' +
  'body.ux-zen #hud,body.ux-zen #stats,body.ux-zen #env,body.ux-zen #ux-scenes{opacity:0!important;pointer-events:none!important}' +
  'body.ux-zen #ux-zen-exit{display:block}' +
  '@media (max-width:768px),(hover:none){' +
  '#ux-scenes{top:auto;right:auto;left:90px;bottom:10px;max-width:calc(100vw - 210px)}' +
  '#ux-scenes button{min-height:44px;padding:8px 11px}' +
  '#ux-zen-exit{min-height:44px;padding:10px 16px}}' +
  '@media (prefers-reduced-motion:reduce){#ux-scenes,#ux-scenes button{transition:none}}';

function initSceneBar({ Snd, toggleShortcuts }){
  let search = '';
  try { search = location.search; } catch { search = ''; }
  if (PROBE_DRIVEN && !/[?&]uxbar=1(?:&|#|$)/.test(search)) return;
  const st = document.createElement('style');
  st.id = 'ux-scenes-css';
  st.textContent = SCENE_BAR_CSS;
  document.head.appendChild(st);

  const bar = document.createElement('nav');
  bar.id = 'ux-scenes';
  bar.setAttribute('aria-label', '佳境速览与快捷入口');
  if (innerWidth < 960) bar.classList.add('collapsed');

  const toggleBtn = document.createElement('button');
  toggleBtn.type = 'button';
  toggleBtn.className = 'ux-sb-toggle';
  toggleBtn.textContent = '佳境';
  toggleBtn.setAttribute('aria-expanded', bar.classList.contains('collapsed') ? 'false' : 'true');
  toggleBtn.addEventListener('click', () => {
    const collapsed = bar.classList.toggle('collapsed');
    toggleBtn.setAttribute('aria-expanded', collapsed ? 'false' : 'true');
  });
  bar.appendChild(toggleBtn);

  const body = document.createElement('div');
  body.className = 'ux-sb-body';
  const sceneBtns = new Map();
  const clearSceneMarks = () => { for (const b of sceneBtns.values()) b.classList.remove('on'); };

  const applyCuratedScene = (id) => {
    const sc = findCuratedScene(id);
    if (!sc) return;
    HOOKS.walkExit?.();
    if (REEL.on) toggleReel();
    stopSeasonDemo('scene');
    introCancel(); tourStop(); cancelCamFly();
    const festBtn = envEl && envEl.querySelector('[data-act="festival"]');
    const fwBtn = envEl && envEl.querySelector('[data-act="fireworks"]');
    if (festivalState().on && sc.act !== 'festival') festBtn?.click();
    if (fireworksState().on && sc.act !== 'fireworks') fwBtn?.click();
    applyState({ season: sc.season, hour: sc.hour, weather: sc.weather }, { via: 'ui' });
    if (sc.act === 'festival' && !festivalState().on) festBtn?.click();
    if (sc.act === 'fireworks' && !fireworksState().on) fwBtn?.click();
    gotoViewpoint(sc.view, 1.5, 'manual');
    clearSceneMarks();
    sceneBtns.get(id)?.classList.add('on');
    toast(`${sc.label} · ${sc.desc}`);
  };

  const { walkQuick, soundQuick, setZen } = appendSceneControls(body, sceneBtns, applyCuratedScene, envEl, syncQuick, toggleShortcuts);

  bar.appendChild(body);
  document.body.appendChild(bar);

  const exitZenBtn = document.createElement('button');
  exitZenBtn.id = 'ux-zen-exit';
  exitZenBtn.type = 'button';
  exitZenBtn.textContent = '退出纯净（U / Esc）';
  exitZenBtn.addEventListener('click', () => setZen(false));
  document.body.appendChild(exitZenBtn);

  function syncQuick(){
    const walkOn = !!envEl?.querySelector('button[data-act="walk"]')?.classList.contains('on');
    walkQuick.classList.toggle('on', walkOn);
    soundQuick.classList.toggle('on', !!(Snd && Snd.on));
  }
  envEl?.addEventListener('click', (e) => {
    if (e.target && e.target.closest && e.target.closest('button[data-axis]')) clearSceneMarks();
    setTimeout(syncQuick, 0);
  });
  /* 面板展开时把本条收起来（2026-12-12 · 复核）。
     为什么：窄屏下 #ux-scenes 定位在 bottom:10px / left:90px、z-index:9，
     而 #env 面板是 bottom:10px / left:10px、z-index:8 —— 浮层压在面板上方，
     实测把「时段」滑杆、季节首颗、天气首颗全挡住了。面板一开就把本条折成那颗
     「佳境」钮（只占 62px），关掉面板再按用户原来的意图恢复。
     ⚠️ 不删节点、不改 user 的 collapsed 意向：另存 autoCollapsed，面板关时只撤销自己加的那次折叠。 */
  let autoCollapsed = false;
  const envPanel = document.getElementById('env');
  /* ⑧ 窄屏「看灯笼」浮钮同样会让位（2026-12-12 · 复核）：
     它钉在 right:10px / bottom:74px，面板展开后右上角正好落在那里 —— 实测盖住「雪霁」半个按钮。
     面板开着时藏起来（display 由内联样式控制，关面板即还原；不用 visibility 以免仍吃点击）。 */
  const seeLantern = document.getElementById('see-lantern');
  /* ⚠️ 2026-12-13 polish20：只在窄屏/触屏版式让位。桌面版式里佳境条在右上、面板在左下，
     本无重叠；原版不分版式，桌面一开面板佳境条也被折起。条件与 index.html 窄屏 @media 同一条。 */
  const _mqFloat = (() => { try { return matchMedia('(max-width:768px), (hover:none)'); } catch { return null; } })();
  const revealFloaters = (openRaw) => {
    const open = openRaw && !!(_mqFloat && _mqFloat.matches);
    if (open && !bar.classList.contains('collapsed')){
      bar.classList.add('collapsed'); autoCollapsed = true;
      toggleBtn.setAttribute('aria-expanded', 'false');
    } else if (!open && autoCollapsed){
      bar.classList.remove('collapsed'); autoCollapsed = false;
      toggleBtn.setAttribute('aria-expanded', 'true');
    }
    if (seeLantern) seeLantern.style.display = open ? 'none' : '';
  };
  if (envPanel){
    new MutationObserver(() => revealFloaters(envPanel.classList.contains('expanded')))
      .observe(envPanel, { attributes: true, attributeFilter: ['class'] });
    revealFloaters(envPanel.classList.contains('expanded'));   // 初次：面板若已是展开态也要让位
  }

  addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && document.body.classList.contains('ux-zen')){
      e.preventDefault();
      e.stopImmediatePropagation();
      setZen(false);
      return;
    }
    if (isZenToggleKey(e)){
      e.preventDefault();
      setZen(!document.body.classList.contains('ux-zen'));
      return;
    }
    setTimeout(syncQuick, 0);
  }, true);
  syncQuick();
}

/* 把场景按钮和快捷按钮集中装配：行为只依赖调用方明确传入的节点与回调，initSceneBar 不再同时承担整段 DOM 组装。 */
function appendSceneControls(body, sceneBtns, applyCuratedScene, envEl, syncQuick, toggleShortcuts){
  for (const sc of CURATED_SCENES){
    const b = document.createElement('button');
    b.type = 'button';
    b.dataset.scene = sc.id;
    b.textContent = sc.label;
    b.title = sc.desc;
    b.addEventListener('click', () => applyCuratedScene(sc.id));
    sceneBtns.set(sc.id, b);
    body.appendChild(b);
  }

  const sep = document.createElement('span');
  sep.className = 'ux-sb-sep';
  sep.setAttribute('aria-hidden', 'true');
  body.appendChild(sep);

  const mkQuick = (label, title, onClick) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = label;
    if (title) b.title = title;
    b.addEventListener('click', onClick);
    body.appendChild(b);
    return b;
  };
  const walkQuick = mkQuick('漫游', '第一人称漫游（WASD）', () => {
    envEl?.querySelector('button[data-act="walk"]')?.click();
    setTimeout(syncQuick, 0);
  });
  const soundQuick = mkQuick('音景', '开关环境音景（M）', () => {
    envEl?.querySelector('button[data-act="sound"]')?.click();
    setTimeout(syncQuick, 0);
  });
  const setZen = (on) => {
    const next = !!on;
    document.body.classList.toggle('ux-zen', next);
    if (next) toast('已进入纯净观景（按 U 或 Esc 退出）', 2200);
  };
  mkQuick('纯净', '隐藏全部界面，沉浸观景（U）', () => setZen(!document.body.classList.contains('ux-zen')));
  mkQuick('?', '快捷键说明（?）', () => toggleShortcuts());
  return { walkQuick, soundQuick, setZen };
}

/* ── 总装：11-loop 在 Snd / QOS / WALK 建好之后调一次 ── */
export function initUx({ Snd, QOS }){
  /* 反馈出口先挂：deep 模块（11e-postcard / 11-loop / 02-scene）经 HOOKS 调，不静态 import 本模块 */
  HOOKS.feedback = feedback;
  syncGuideClass();
  const saveSound = bindSoundPrefs(Snd);
  watchBattery(QOS);
  initFreshDots();
  const toggleShortcuts = initShortcutsOverlay();
  initSceneBar({ Snd, toggleShortcuts });
  if (!PROBE_DRIVEN){
    let fedHintShown = false;
    HOOKS.onPondClick = () => {
      logToday('喂锦鲤');   // M4（?viewer=0 时 logToday 自己不写）
      if (fedHintShown) return;
      fedHintShown = true;
      toast('投饵惊鲤 · 水波漾开，锦鲤循声而来');
    };
  }
  addEventListener('hashchange', () => { if (applySharedView(location.hash)) toast('已按链接换到分享的景色'); });
  initViewerM({ Snd });
  return { saveSound, toggleShortcuts };
}
