// 11f-yuanqian：「园签」—— 一级面板（polish22 · 2026-12-14）
//
// ── 为什么要有它 ──────────────────────────────────────────────────────────
// 老黄（2026-12-14）："导航/控制面板随着功能的增加越来越繁琐了，有没有既保证美观
// （且与项目画风融合）又能保证快捷便利、还要让体验者一目了然的面板？"
// 原面板 8 行约 50 枚同款按钮，第一次来的人不知道先点哪个；演示（现 12 站）更是只能靠 ?demo=1 打开。
//
// ── 做法：只做"门面"，不另起一套逻辑 ──────────────────────────────────────
//   · 底部一条木签：导赏 / 时令 / 观景 / 雅事 / 留影 五个入口 + 「⋯」。点开一张宣纸小卡。
//   · 卡里的按钮全部是**代理**：点它 = 点原面板里同 data-* 的那枚按钮（envEl 里的 .click()）。
//     所以巡游、偶得、机位、灯会、天气互斥置灰、快捷键、门禁口径……一个字不用重写，也不会两套逻辑打架。
//     状态（on / 置灰 / 原因提示）从原按钮回读，原按钮是唯一真相。
//   · 两样原面板没有的：「导赏」一键开 12 站演示（demoStart）；「花信」十二月拨盘
//     （按住拖 = 手动光阴流转，阴影走 polish22 的 4Hz 节流）；「观景」一张按真实池形画的园图，点哪飞哪。
//   · 原面板一枚不少，收在左下角「游园设置」里（⋯ → 全部设置 也能开）。
//
// ── 开关 ────────────────────────────────────────────────────────────────
//   ?panel=classic  不挂园签（回到 polish21 的样子，佳境速览条照旧）。
//   门禁（navigator.webdriver）下默认不挂，与佳境速览条同一口径；?yq=1 强制挂（yuanqian-guard 用）。
import { CFG, HOOKS } from './00-config.js';
import { PROBE_DRIVEN } from './02-scene.js';
import { POND_PTS } from './05-water.js';
import { VIEWPOINTS, HERO_POS, DEMO, demoStart, demoStop } from './08-assemble.js';
import { envEl, ENV, applyState, setShadowLapse } from './12-env.js';
import { doyOf, dateOfDoy } from './12h-solar.js';
import { FLOWER_MONTHS, doyOfAngle, angleOfDoy } from './00c-ux.js';

const Q = (() => { try { return location.search; } catch { return ''; } })();
const flag = (re) => re.test(Q);
export const YQ_OFF = flag(/[?&]panel=classic(?:&|#|$)/);

/* 园图上的点位：机位 id → 平面坐标（x, z）。大多直接取机位的注视点；
   注视点在天上或在远处的（荷风四面看的是对岸）另给。近观类不单独落点，挂在母点下面的小字里。 */
function pinsOf(){
  const V = VIEWPOINTS || [];
  const at = (id) => { const v = V.find(p => p.id === id); return v ? [v.target.x, v.target.z] : null; };
  const hp = HERO_POS ? [HERO_POS.x, HERO_POS.z] : at('hero');
  return [
    { id: 'hall',      label: '远香堂', xy: [0, -12.5], near: [['plaque', '匾联']] },
    { id: 'koi',       label: '观鱼',   xy: [-7.2, 1.0] },
    { id: 'bridge',    label: '石拱桥', xy: at('bridge') || [8.4, 4.6] },
    { id: 'pavilion',  label: '荷风四面', xy: [14.5, -3.2] },
    { id: 'hero',      label: '云根',   xy: hp, near: [['stele', '题名石'], ['heroPeak', '主峰']] },
    { id: 'plumRed',   label: '红梅',   xy: at('plumRed') || [22.5, -16.5] },
    { id: 'plumYellow',label: '腊梅',   xy: at('plumYellow') || [-23.5, 17] },
    { id: 'osmanthus', label: '桂花',   xy: at('osmanthus') || [23.5, 17] },
    { id: 'lantern',   label: '石灯笼', xy: at('lantern') || [40, 6] },
    { id: 'stable',    label: '马厩',   xy: [40, -2], near: [['stableNear', '厩内']] },
    { id: 'flowerGarden', label: '花圃', xy: [40, -12.9] },
  ].filter(p => p.xy);
}

const CSS = `
html.yq-on #ux-scenes{display:none!important}
#yq{position:fixed;left:50%;bottom:16px;transform:translateX(-50%);z-index:12;font-family:"Songti SC","STSong","SimSun","Noto Serif SC",serif;
  user-select:none;-webkit-user-select:none}
#yq .yq-bar{display:flex;align-items:stretch;gap:2px;padding:5px 6px;border-radius:9px;
  background:linear-gradient(180deg,rgba(250,245,232,.93),rgba(238,229,208,.93));
  border:1px solid rgba(120,92,60,.45);box-shadow:0 6px 22px rgba(40,28,14,.22),inset 0 1px 0 rgba(255,255,255,.7);
  backdrop-filter:blur(8px);-webkit-backdrop-filter:blur(8px)}
#yq .yq-tab{appearance:none;border:0;background:none;cursor:pointer;display:flex;flex-direction:column;align-items:center;gap:3px;
  min-width:58px;padding:5px 8px 4px;border-radius:6px;color:#2b241b;font:inherit}
#yq .yq-tab:hover{background:rgba(120,92,60,.10)}
#yq .yq-tab i{font-style:normal;display:grid;place-items:center;width:24px;height:24px;border-radius:4px;font-size:14px;font-weight:700;
  color:#b3261e;border:1.5px solid #b3261e;line-height:1;transition:background .2s,color .2s}
#yq .yq-tab span{font-size:12px;letter-spacing:.18em;padding-left:.18em}
#yq .yq-tab[aria-expanded="true"] i,#yq .yq-tab.lead i{background:#b3261e;color:#fbf1e6}
#yq .yq-sep{width:1px;margin:6px 3px;background:rgba(120,92,60,.28)}
#yq .yq-card{position:absolute;left:50%;bottom:calc(100% + 10px);transform:translateX(-50%) translateY(6px);opacity:0;pointer-events:none;
  width:min(520px,calc(100vw - 24px));max-height:min(62vh,560px);overflow:auto;padding:14px 16px 12px;border-radius:10px;color:#2b241b;
  background:rgba(250,245,232,.985);border:1px solid rgba(120,92,60,.45);box-shadow:0 10px 30px rgba(40,28,14,.28);
  backdrop-filter:blur(12px);-webkit-backdrop-filter:blur(12px);transition:opacity .18s,transform .18s}
#yq .yq-card.show{opacity:1;transform:translateX(-50%) translateY(0);pointer-events:auto}
#yq h4{margin:0 0 8px;font-size:15px;letter-spacing:.3em;font-weight:600;display:flex;align-items:center;gap:8px}
#yq h4 small{font-size:11px;letter-spacing:.08em;font-weight:400;color:#7a6650}
#yq .yq-row{display:flex;flex-wrap:wrap;gap:6px;margin:6px 0 10px}
#yq .yq-row b{width:100%;font-size:11px;letter-spacing:.2em;color:#7a6650;font-weight:400}
#yq button.yq-b{appearance:none;font:inherit;font-size:13px;letter-spacing:.08em;cursor:pointer;color:#2b241b;padding:6px 11px;border-radius:6px;
  background:rgba(255,255,255,.55);border:1px solid rgba(120,92,60,.38)}
#yq button.yq-b:hover{background:rgba(255,255,255,.9)}
#yq button.yq-b.on{background:#2b2620;color:#fbf3e3;border-color:#2b2620}
#yq button.yq-b[aria-disabled="true"]{opacity:.42}
#yq button.yq-hero{display:flex;align-items:center;gap:12px;width:100%;text-align:left;padding:12px 14px;border-radius:8px;
  background:#b3261e;color:#fdf3ea;border:0;font-size:16px;letter-spacing:.2em;cursor:pointer;box-shadow:inset 0 0 0 1px rgba(255,235,220,.35)}
#yq button.yq-hero small{display:block;font-size:11px;letter-spacing:.06em;opacity:.85;margin-top:3px}
#yq button.yq-hero:hover{filter:brightness(1.07)}
#yq .yq-cards{display:grid;grid-template-columns:repeat(3,1fr);gap:8px}
#yq .yq-cards button{display:flex;flex-direction:column;align-items:flex-start;gap:2px;text-align:left;min-height:58px}
#yq .yq-cards button small{font-size:11px;color:#7a6650;letter-spacing:0}
#yq .yq-cards button.on small{color:#e9dcc4}
#yq .yq-map{display:block;width:100%;height:auto;border-radius:8px;background:#f1e7cf;
  box-shadow:inset 0 0 0 1px rgba(120,92,60,.35),inset 0 0 40px rgba(150,120,80,.18)}
#yq .yq-map .pin{cursor:pointer}
#yq .yq-map .pin circle{fill:#b3261e;stroke:#fbf1e6;stroke-width:.5}
#yq .yq-map .pin text{font-size:2.5px;fill:#2b241b;paint-order:stroke;stroke:#f1e7cf;stroke-width:.7px;letter-spacing:.1px}
#yq .yq-map .pin:hover circle,#yq .yq-map .pin.on circle{r:1.6;fill:#2b2620}
#yq .yq-dialwrap{display:flex;gap:14px;align-items:center}
#yq .yq-dial{width:168px;height:168px;flex:none;touch-action:none;cursor:grab}
#yq .yq-dial:active{cursor:grabbing}
#yq .yq-dial text{font-size:7.5px;fill:#2b241b}
#yq .yq-dial .cur text{fill:#fbf1e6;font-size:6px}
#yq .yq-dialinfo{font-size:13px;line-height:1.7;letter-spacing:.06em}
#yq .yq-dialinfo em{font-style:normal;display:block;font-size:22px;letter-spacing:.2em;color:#b3261e}
#yq input[type=range]{width:100%;accent-color:#b3261e}
#yq .yq-note{font-size:11px;color:#7a6650;letter-spacing:.04em;margin:2px 0 0}
#yq.hide,body.demo-on #yq,body.ux-zen #yq{display:none}
body.yq-open #see-lantern{display:none!important}
#yq .yq-tab:focus-visible,#yq button.yq-b:focus-visible,#yq button.yq-hero:focus-visible,#yq .yq-dial:focus-visible,#yq .yq-map .pin:focus-visible{
  outline:2px solid #b3261e;outline-offset:2px}
@media (max-width:768px),(hover:none){
  #yq{left:max(86px,calc(env(safe-area-inset-left,0px) + 76px));right:max(8px,calc(env(safe-area-inset-right,0px) + 4px));
    bottom:max(10px,calc(env(safe-area-inset-bottom,0px) + 6px));transform:none}
  #yq .yq-bar{justify-content:space-between}
  #yq .yq-tab{min-width:0;flex:1;padding:6px 2px;min-height:44px}
  #yq .yq-tab span{letter-spacing:.06em;padding-left:0}
  #yq .yq-card{position:fixed;left:max(8px,calc(env(safe-area-inset-left,0px) + 4px));right:max(8px,calc(env(safe-area-inset-right,0px) + 4px));
    bottom:calc(max(10px,calc(env(safe-area-inset-bottom,0px) + 6px)) + 68px);width:auto;transform:translateY(8px);
    max-height:calc(100dvh - 104px)}
  #yq .yq-card.show{transform:none}
  #yq button.yq-b{min-height:44px}
  #yq .yq-cards{grid-template-columns:repeat(2,1fr)}
  #yq .yq-dial{width:140px;height:140px}
}
@media (max-height:500px){
  #yq .yq-card{bottom:calc(max(10px,calc(env(safe-area-inset-bottom,0px) + 6px)) + 74px);
    max-height:calc(100dvh - 96px);padding:10px 14px 8px}
  #yq h4{margin:0 0 6px}
  #yq .yq-row{margin:4px 0 6px;gap:5px}
  #yq .yq-dial{width:116px;height:116px}
  #yq .yq-dialinfo em{font-size:18px}
}
@media (prefers-reduced-motion:reduce){#yq .yq-card,#yq .yq-tab i{transition:none}}
`;

const h = (tag, attrs = {}, kids = []) => {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)){
    if (k === 'class') e.className = v;
    else if (k === 'text') e.textContent = v;
    else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else e.setAttribute(k, v);
  }
  for (const c of [].concat(kids)) if (c) e.appendChild(typeof c === 'string' ? document.createTextNode(c) : c);
  return e;
};
const SVGNS = 'http://www.w3.org/2000/svg';
const s = (tag, attrs = {}) => { const e = document.createElementNS(SVGNS, tag); for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v); return e; };

/* 原面板里的那枚按钮：一切代理都落在它身上 */
const src = (sel) => envEl && envEl.querySelector(sel);
const proxies = [];
function proxy(label, sel, extra = {}){
  const b = h('button', { type: 'button', class: 'yq-b', text: label, ...extra });
  b.addEventListener('click', () => {
    const t = src(sel);
    if (!t){ return; }
    t.click();
    setTimeout(syncAll, 0); setTimeout(syncAll, 400);
  });
  proxies.push([b, sel]);
  return b;
}
function syncAll(){
  for (const [b, sel] of proxies){
    const t = src(sel);
    if (!t){ b.hidden = true; continue; }
    const on = t.classList.contains('on') || t.classList.contains('active') || t.getAttribute('aria-pressed') === 'true';
    b.classList.toggle('on', on);
    const dis = t.getAttribute('aria-disabled') === 'true';
    if (dis) b.setAttribute('aria-disabled', 'true'); else b.removeAttribute('aria-disabled');
    b.title = t.title || '';
  }
  if (realBtn){ const c = document.getElementById('realSeason'); realBtn.classList.toggle('on', !!(c && c.checked)); }
  syncPins(); syncDial(); syncHour();
}

/* ── 时令卡：时段条（代理 #hourSlider）+ 花信拨盘 + 季节 / 天气 ── */
let hourEl = null, dialCur = null, dialInfo = null;
function syncHour(){
  const hs = document.getElementById('hourSlider');
  if (hourEl && hs && document.activeElement !== hourEl) hourEl.value = hs.value;
}
function hourRow(){
  hourEl = h('input', { type: 'range', min: '0', max: '24', step: '0.1', value: '12.5', 'aria-label': '时辰' });
  const fwd = (type) => () => {
    const hs = document.getElementById('hourSlider'); if (!hs) return;
    hs.value = hourEl.value; hs.dispatchEvent(new Event(type, { bubbles: true }));
  };
  hourEl.addEventListener('input', fwd('input'));
  hourEl.addEventListener('change', fwd('change'));
  return h('div', { class: 'yq-row' }, [h('b', { text: '时辰' }), hourEl,
    proxy('晨', 'button[data-axis="time"][data-v="morning"]'), proxy('午', 'button[data-axis="time"][data-v="noon"]'),
    proxy('暮', 'button[data-axis="time"][data-v="dusk"]'), proxy('夜', 'button[data-axis="time"][data-v="night"]'),
    proxy('一日流转 ▸', 'button[data-act="reel"]')]);
}
function dialSvg(){
  const R = 46, svg = s('svg', { viewBox: '-60 -60 120 120', class: 'yq-dial', role: 'slider', 'aria-label': '花信：按住拖动，日子跟着走', tabindex: '0' });
  svg.appendChild(s('circle', { r: R + 8, fill: 'rgba(255,255,255,.5)', stroke: 'rgba(120,92,60,.45)', 'stroke-width': '.8' }));
  svg.appendChild(s('circle', { r: R - 8, fill: 'none', stroke: 'rgba(120,92,60,.25)', 'stroke-width': '.6' }));
  FLOWER_MONTHS.forEach((name, i) => {
    const a = angleOfDoy(doyOf(i + 1, 15)), x = Math.sin(a) * R, y = -Math.cos(a) * R;
    const t = s('text', { x: x.toFixed(2), y: (y + 2.6).toFixed(2), 'text-anchor': 'middle' }); t.textContent = name.length > 1 ? name : name;
    if (name.length > 1) t.setAttribute('font-size', '6');
    svg.appendChild(t);
    const a0 = angleOfDoy(doyOf(i + 1, 1));
    svg.appendChild(s('line', { x1: (Math.sin(a0) * (R - 8)).toFixed(2), y1: (-Math.cos(a0) * (R - 8)).toFixed(2),
      x2: (Math.sin(a0) * (R + 8)).toFixed(2), y2: (-Math.cos(a0) * (R + 8)).toFixed(2), stroke: 'rgba(120,92,60,.3)', 'stroke-width': '.5' }));
  });
  dialCur = s('g', { class: 'cur' });
  dialCur.appendChild(s('circle', { r: 6.5, fill: '#b3261e' }));
  const ct = s('text', { y: '2.2', 'text-anchor': 'middle' }); dialCur.appendChild(ct);
  svg.appendChild(dialCur);
  const center = s('text', { y: '3', 'text-anchor': 'middle', 'font-size': '9', fill: '#7a6650' }); center.textContent = '花信';
  svg.appendChild(center);
  /* 拖：角度 → 日子。按下即开阴影节流（与演示光阴站同一条 4Hz），松手收尾补一张当日阴影。 */
  let dragging = false, lastDoy = -1;
  const toDoy = (e) => {
    const r = svg.getBoundingClientRect();
    const x = e.clientX - (r.left + r.width / 2), y = e.clientY - (r.top + r.height / 2);
    return doyOfAngle(Math.atan2(x, -y));
  };
  const go = (doy, dur) => {
    if (doy === lastDoy) return; lastDoy = doy;
    try { applyState({ doy }, { via: 'ui', dur }); } catch { /* 拨不动不拦 */ }
    syncDial(doy);
  };
  svg.addEventListener('pointerdown', (e) => {
    dragging = true; lastDoy = -1; try { svg.setPointerCapture(e.pointerId); } catch { /* 旧浏览器 */ }
    try { setShadowLapse(true); } catch { /* */ }
    go(toDoy(e), 0.2);
  });
  svg.addEventListener('pointermove', (e) => { if (dragging) go(toDoy(e), 0.2); });
  const end = () => { if (!dragging) return; dragging = false; try { setShadowLapse(false); } catch { /* */ } };
  svg.addEventListener('pointerup', end); svg.addEventListener('pointercancel', end);
  svg.addEventListener('keydown', (e) => {
    const d = e.key === 'ArrowRight' || e.key === 'ArrowUp' ? 5 : e.key === 'ArrowLeft' || e.key === 'ArrowDown' ? -5 : 0;
    if (!d) return; e.preventDefault(); e.stopPropagation();
    go(((ENV.doy - 1 + d) % 365 + 365) % 365 + 1, 0.6);
  });
  return svg;
}
function syncDial(doyArg){
  if (!dialCur) return;
  const doy = doyArg || ENV.doy || 191;
  const a = angleOfDoy(doy), R = 30;   // 红点走内圈，不压花名
  dialCur.setAttribute('transform', `translate(${(Math.sin(a) * R).toFixed(2)},${(-Math.cos(a) * R).toFixed(2)})`);
  const { month, day } = dateOfDoy(doy);
  dialCur.querySelector('text').textContent = String(month);
  if (dialInfo) dialInfo.firstChild.textContent = `${month}月${day}日`;
  if (dialInfo) dialInfo.lastChild.textContent = `${FLOWER_MONTHS[month - 1]}月 · 按住圆盘拖一圈，就是一年`;
}
function cardTime(){
  dialInfo = h('div', { class: 'yq-dialinfo' }, [h('em', { text: '' }), h('span', { text: '' })]);
  return [
    h('h4', {}, ['时令', h('small', { text: '时辰 · 花信 · 季节 · 天气' })]),
    hourRow(),
    h('div', { class: 'yq-dialwrap' }, [dialSvg(), dialInfo]),
    h('div', { class: 'yq-row' }, [h('b', { text: '季节' }),
      proxy('春', 'button[data-axis="season"][data-v="spring"]'), proxy('夏', 'button[data-axis="season"][data-v="summer"]'),
      proxy('秋', 'button[data-axis="season"][data-v="autumn"]'), proxy('冬', 'button[data-axis="season"][data-v="winter"]'),
      proxy('四季轮转 ▸', 'button[data-act="season-demo"]'),
      (() => { const b = h('button', { type: 'button', class: 'yq-b', text: '跟随今日节令' });
        b.addEventListener('click', () => { const c = document.getElementById('realSeason'); if (c){ c.click(); setTimeout(() => b.classList.toggle('on', c.checked), 0); } });
        realBtn = b; return b; })()]),
    h('div', { class: 'yq-row' }, [h('b', { text: '天气' }),
      ...[['clear', '风和日丽'], ['afterrain', '雨后初晴'], ['drizzle', '细雨'], ['storm', '狂风暴雨'], ['mist', '薄雾烟霭'], ['snow', '银装素裹'], ['snowclear', '雪霁']]
        .map(([v, n]) => proxy(n, `button[data-axis="weather"][data-v="${v}"]`))]),
  ];
}
let realBtn = null;

/* ── 观景卡：园图 ── */
let pinEls = [];
function syncPins(){
  /* 机位没有"当前"状态可回读（相机能被拖走）；只在点过之后亮一下，下一次点别的就换。 */
}
function mapSvg(){
  const W = CFG.garden.w, D = CFG.garden.d, x0 = -W / 2 - 3, x1 = 49, z0 = -D / 2 - 3, z1 = D / 2 + 3;
  const svg = s('svg', { viewBox: `${x0} ${z0} ${x1 - x0} ${z1 - z0}`, class: 'yq-map', role: 'group', 'aria-label': '园图：点哪里，飞到哪里' });
  const ink = 'rgba(60,44,28,.75)';
  /* 院墙（CFG.garden，与 07-ground makeWalls 同一组尺寸）与南墙月洞门 */
  svg.appendChild(s('rect', { x: -W / 2, y: -D / 2, width: W, height: D, rx: 0.6, fill: 'rgba(255,252,242,.55)', stroke: ink, 'stroke-width': '.7' }));
  svg.appendChild(s('circle', { cx: 0, cy: D / 2, r: 1.6, fill: '#f1e7cf', stroke: ink, 'stroke-width': '.5' }));
  /* 马厩院（墙外东侧）：按 15e 矮木栅实际范围画（makeStable(40,−2,yaw π)：栅 FW 5.6 / 前 FD 4.7 / 后到厩身 BZ1 4.4
     ⇒ 世界 x 34.4~45.6、z −6.4~2.7）。旧框 z −10~9 过大，与北侧花圃框（z −17.6~−7.9）叠了约 2m（2026-12-14）。 */
  svg.appendChild(s('rect', { class: 'yq-stable', x: 34.2, y: -6.6, width: 11.6, height: 9.5, rx: 0.5, fill: 'rgba(255,252,242,.35)', stroke: ink, 'stroke-width': '.45', 'stroke-dasharray': '1.2 .8' }));
  /* 花圃：马厩北侧独立园区（15f-flower-garden FG）；画出实际范围，避免园图把它留成空白。 */
  svg.appendChild(s('rect', { class: 'yq-garden', x: 32.6, y: -17.6, width: 14.8, height: 9.7, rx: 0.45,
    fill: 'rgba(112,137,83,.16)', stroke: 'rgba(72,91,57,.72)', 'stroke-width': '.45' }));
  const gardenLabel = s('text', { x: 40, y: -16.2, 'text-anchor': 'middle', 'font-size': '1.5', fill: '#586543' });
  gardenLabel.textContent = '花圃'; svg.appendChild(gardenLabel);
  /* 池：真池形（05-water POND_PTS；Shape 的 y 轴落到世界 −z，池心在世界 z=3） */
  if (POND_PTS && POND_PTS.length){
    const d = POND_PTS.map((p, i) => `${i ? 'L' : 'M'}${p.x.toFixed(2)},${(3 - p.y).toFixed(2)}`).join('') + 'Z';
    svg.appendChild(s('path', { class: 'yq-pond', d, fill: 'rgba(122,150,148,.45)', stroke: 'rgba(60,80,78,.7)', 'stroke-width': '.5' }));
    for (let k = 0; k < 5; k++){   // 几笔水纹
      const y = 3 - 5 + k * 2.4, x = -12 + (k % 2) * 13;
      svg.appendChild(s('path', { d: `M${x},${y} q1.4,-.6 2.8,0 t2.8,0`, fill: 'none', stroke: 'rgba(60,80,78,.35)', 'stroke-width': '.3' }));
    }
  }
  /* 远香堂、荷风四面、石拱桥：几笔意思到 */
  svg.appendChild(s('rect', { x: -5.5, y: -15.5, width: 11, height: 6, fill: 'rgba(60,44,28,.12)', stroke: ink, 'stroke-width': '.5' }));
  svg.appendChild(s('rect', { x: 12.6, y: -5, width: 3.8, height: 3.8, fill: 'rgba(60,44,28,.12)', stroke: ink, 'stroke-width': '.45' }));
  svg.appendChild(s('path', { d: 'M7.2,4.6 q1.2,-1.1 2.4,0', fill: 'none', stroke: ink, 'stroke-width': '.7' }));
  const tl = s('text', { x: x0 + 1.2, y: z1 - 1.2, 'font-size': '2.2', fill: '#7a6650' }); tl.textContent = '园图 · 写意，非实测';
  svg.appendChild(tl);
  /* 点位 */
  pinEls = [];
  for (const p of pinsOf()){
    const g = s('g', { class: 'pin', transform: `translate(${p.xy[0].toFixed(2)},${p.xy[1].toFixed(2)})`, tabindex: '0', role: 'button', 'aria-label': '飞到 ' + p.label });
    g.appendChild(s('circle', { r: 1.25 }));
    const t = s('text', { x: '0', y: '-2.1', 'text-anchor': 'middle' }); t.textContent = p.label; g.appendChild(t);
    const fly = () => {
      const b = src(`button[data-view="${p.id}"]`); if (b) b.click();
      pinEls.forEach(e => e.classList.toggle('on', e === g));
      showNear(p);
    };
    g.addEventListener('click', fly);
    g.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' '){ e.preventDefault(); fly(); } });
    pinEls.push(g); svg.appendChild(g);
  }
  return svg;
}
let nearRow = null;
function showNear(p){
  if (!nearRow) return;
  nearRow.replaceChildren(h('b', { text: p.near ? p.label + ' · 再走近些' : '更多' }));
  for (const [id, label] of (p.near || [])) nearRow.appendChild(proxy(label, `button[data-view="${id}"]`));
  nearRow.appendChild(proxy('全园', 'button[data-view="overview"]'));
  nearRow.appendChild(proxy('偶得一景', 'button[data-act="random"]'));
}
function cardView(){
  nearRow = h('div', { class: 'yq-row' });
  showNear({ label: '', near: null });
  return [h('h4', {}, ['观景', h('small', { text: '点园图上的红点，飞到那里' })]), mapSvg(), nearRow];
}

/* ── 导赏卡 ── */
function cardTour(){
  const hero = h('button', { type: 'button', class: 'yq-hero' }, [h('span', {}, ['开始导赏', h('small', { text: '约两分半 · 四季、昼夜、一场雨、光阴流转、上元灯火' })])]);
  hero.addEventListener('click', () => { close(); try { if (DEMO.on) demoStop(); demoStart(); } catch { /* */ } });
  return [
    h('h4', {}, ['导赏', h('small', { text: '第一次来，从这里开始' })]),
    hero,
    h('p', { class: 'yq-note', text: '演示中：→ / PageDown 下一站，← / PageUp 上一站，Esc 结束。' }),
    h('div', { class: 'yq-row' }, [h('b', { text: '也可以' }),
      proxy('十景巡游 ▸', 'button[data-act="tour"]'), proxy('偶得一景', 'button[data-act="random"]'), proxy('步行入园', 'button[data-act="walk"]')]),
  ];
}

/* ── 雅事卡 ── */
function cardJoy(){
  const c = (sel, name, note) => { const b = proxy(name, sel); b.appendChild(h('small', { text: note })); return b; };
  return [
    h('h4', {}, ['雅事', h('small', { text: '一键成景，可以叠着开' })]),
    h('div', { class: 'yq-cards' }, [
      c('button[data-act="festival"]', '上元灯会', '夜 · 河灯 · 灯串'),
      c('button[data-act="fireworks"]', '烟花', '夜空写字'),
      c('button[data-act="meteor"]', '流星雨', '晴夜 · 四季各一场'),
      c('button[data-view="rainbow"]', '彩虹', '雨后初晴'),
      c('button[data-act="fish"]', '鱼趣', '撒一把鱼食'),
      c('button[data-act="blind"]', '珠帘', '卷起 / 放下'),
    ]),
  ];
}

/* ── 留影卡 ── */
function cardShot(){
  return [
    h('h4', {}, ['留影', h('small', { text: '带走这一幅' })]),
    h('div', { class: 'yq-row' }, [
      proxy('明信片', 'button[data-act="shot"]'), proxy('分享图', 'button[data-act="shareimg"]'), proxy('复制链接', 'button[data-act="share"]'),
      proxy('四季四联', 'button[data-act="seasons"]'), proxy('长曝光', 'button[data-act="long"]')]),
    h('div', { class: 'yq-row' }, [h('b', { text: '声与静' }), proxy('音景', 'button[data-act="sound"]'),
      (() => { const b = h('button', { type: 'button', class: 'yq-b', text: '纯净观景' });
        b.addEventListener('click', () => { close(); document.body.classList.add('ux-zen'); HOOKS.feedback?.('已进入纯净观景（按 U 或 Esc 退出）', 'hint'); });
        return b; })()]),
  ];
}

/* ── ⋯：画质与全部设置 ── */
function cardMore(){
  return [
    h('h4', {}, ['设置', h('small', { text: '画质 · 快捷键 · 全部按钮' })]),
    h('div', { class: 'yq-row' }, [h('b', { text: '画质' }),
      proxy('自动', 'button[data-quality="auto"]'), proxy('高', 'button[data-quality="high"]'),
      proxy('均衡', 'button[data-quality="balanced"]'), proxy('性能', 'button[data-quality="performance"]')]),
    h('div', { class: 'yq-row' }, [h('b', { text: '其它' }),
      (() => { const b = h('button', { type: 'button', class: 'yq-b', text: '全部设置（经典面板）' });
        b.addEventListener('click', () => { close(); const t = envEl && envEl.querySelector('.drawer-toggle'); if (t && !envEl.classList.contains('expanded')) t.click(); });
        return b; })(),
      (() => { const b = h('button', { type: 'button', class: 'yq-b', text: '快捷键说明' });
        b.addEventListener('click', () => { close(); try { _toggleShortcuts?.(); } catch { /* */ } });
        return b; })()]),
    h('p', { class: 'yq-note', text: '原来的八行按钮一枚不少，都在左下角「游园设置」里。' }),
  ];
}

const TABS = [
  ['tour', '导', '导赏', cardTour], ['time', '时', '时令', cardTime], ['view', '景', '观景', cardView],
  ['joy', '雅', '雅事', cardJoy], ['shot', '影', '留影', cardShot],
];
let root = null, card = null, openId = null;
const tabBtns = new Map();
function open(id, builder){
  if (openId === id){ close(); return; }
  openId = id;
  proxies.length = 0; dialCur = null; dialInfo = null; hourEl = null; realBtn = null; nearRow = null;   // 卡是每次现搭的：旧卡的代理不再回读
  card.replaceChildren(...builder());
  card.classList.add('show');
  document.body.classList.add('yq-open');
  for (const [k, b] of tabBtns) b.setAttribute('aria-expanded', k === id ? 'true' : 'false');
  syncAll();
  /* 窄屏：两层面板别叠（与佳境条 revealFloaters 同一个道理） */
  try { if (envEl && envEl.classList.contains('expanded') && matchMedia('(max-width:768px),(hover:none)').matches) envEl.querySelector('.drawer-toggle')?.click(); } catch { /* */ }
}
function close(){
  openId = null;
  if (card) card.classList.remove('show');
  document.body.classList.remove('yq-open');
  for (const b of tabBtns.values()) b.setAttribute('aria-expanded', 'false');
}
export function yuanqianState(){
  return { on: !!root, open: openId, tabs: [...tabBtns.keys()], proxies: proxies.length,
           missing: proxies.filter(([, sel]) => !src(sel)).map(([, sel]) => sel) };
}
export function yuanqianOpen(id){
  const t = TABS.find(x => x[0] === id) || (id === 'more' ? ['more', '', '', cardMore] : null);
  if (t && root){ if (openId === id) return; open(t[0], t[3]); }
}

let _toggleShortcuts = null;
export function initYuanqian({ toggleShortcuts } = {}){
  if (YQ_OFF || root) return false;
  _toggleShortcuts = typeof toggleShortcuts === 'function' ? toggleShortcuts : null;
  if (PROBE_DRIVEN && !flag(/[?&]yq=1(?:&|#|$)/)) return false;
  if (typeof document === 'undefined' || !envEl) return false;
  const st = document.createElement('style'); st.id = 'yq-css'; st.textContent = CSS; document.head.appendChild(st);
  document.documentElement.classList.add('yq-on');
  root = h('nav', { id: 'yq', 'aria-label': '园签：导赏、时令、观景、雅事、留影' });
  card = h('div', { class: 'yq-card', role: 'dialog', 'aria-label': '园签详情' });
  const bar = h('div', { class: 'yq-bar' });
  for (const [id, glyph, label, builder] of TABS){
    const b = h('button', { type: 'button', class: 'yq-tab' + (id === 'tour' ? ' lead' : ''), 'aria-expanded': 'false', 'data-yq': id },
      [h('i', { text: glyph, 'aria-hidden': 'true' }), h('span', { text: label })]);
    b.addEventListener('click', () => open(id, builder));
    tabBtns.set(id, b); bar.appendChild(b);
  }
  bar.appendChild(h('span', { class: 'yq-sep', 'aria-hidden': 'true' }));
  const more = h('button', { type: 'button', class: 'yq-tab', 'aria-expanded': 'false', 'data-yq': 'more', title: '画质 · 全部设置' },
    [h('i', { text: '⋯', 'aria-hidden': 'true' }), h('span', { text: '设置' })]);
  more.addEventListener('click', () => open('more', cardMore));
  tabBtns.set('more', more); bar.appendChild(more);
  root.appendChild(card); root.appendChild(bar);
  document.body.appendChild(root);
  /* 点卡外 / Esc 收卡 */
  addEventListener('pointerdown', (e) => { if (openId && !root.contains(e.target)) close(); }, true);
  addEventListener('keydown', (e) => { if (openId && e.key === 'Escape'){ close(); } });
  /* 原面板一有动作就回读一次（天气互斥置灰、灯会联动切夜…都在原按钮上体现） */
  envEl.addEventListener('click', () => { if (openId) setTimeout(syncAll, 0); });
  setInterval(() => { if (openId) syncAll(); }, 600);
  /* 窄屏：原面板展开时园签让位（两者都在底边） */
  try {
    const mq = matchMedia('(max-width:768px),(hover:none)');
    const mo = new MutationObserver(() => {
      const hideIt = mq.matches && envEl.classList.contains('expanded');
      root.classList.toggle('hide', hideIt); if (hideIt) close();
    });
    mo.observe(envEl, { attributes: true, attributeFilter: ['class'] });
  } catch { /* 无 MutationObserver 就不让位 */ }
  /* 首访：导赏那枚印亮着（.lead），不弹任何东西 —— 不打扰。 */
  return true;
}
