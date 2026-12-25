// 12o-env-ui.js — 12-env 的纯 DOM 小件与 UI 事件接线（2026-12-25 批一百零四，自 12-env.js 原样搬出）。
// 拆分：面板组导航 / 按钮图标 / 音量滑杆填充 / envEl click / keydown / placeHourTip+syncEnvUI。
// 12-env 的活绑定通过 initEnvUi(ctx) 注入（ctx 用 getter 读）；返回 { placeHourTip, syncEnvUI } 供其调用。
import { HOOKS } from './00-config.js';
import { camera, resetCamera } from './02-scene.js';
import { TOUR, tourStart, tourStop, tourUserTakeover, VIEWPOINTS, gotoViewpoint, introCancel } from './08-assemble.js';
import { fireworksState, meteorState } from './12b-sky.js';
import { fmtHour, weatherMutexReason } from './12a-presets.js';
import { toggleFestival } from './12c-festival.js';
import { PLUM_VIEW_DOY } from './12g-phenology.js';

const envEl = document.getElementById('env');

function installEnvGroups(){
/* ══ 面板组导航（polish11 · T2）════════════════════════════════════════════════
   4 枚「环境 / 景致 / 导览 / 留影」，点了把面板滚到该组第一行。
   ⚠️ 三条硬约束（都是被门禁逼出来的，改前先读）：
   ① **不进内容流**：节点 append 到 `#env`（48×48 的 fixed 锚点），不是 `.drawer-content`。
      进内容流会让 390×844 的 `scrollH-clientH` 从 0 变成 +26 ⇒ mobile-panel-guard
      「一屏放得下（≤2px）」直接红（该档只有 13px 余量，且注释里写明"别再往回收"）。
   ② **必须在 `#env` 内**：main.js 的"点面板外收起"判据是 `!envEl.contains(e.target)`；
      挂到 body 上一点导航就把面板关了。
   ③ **不许挡住门禁的点击点**：mobile-panel-guard 在「面板顶边 -20px、视口中心 x」处点一下
      验收起。导航高 26px、贴面板顶 6px ⇒ 纵向正好覆盖那一点 ⇒ 横向必须避开：
      宽度上限 180px、左缘对齐面板左缘（见 index.html 的 #env-groups 注释）。
   节点用 `<span role="button">` 而不是 `<button>`：smoke 断言 `#env button` 全员 aria-pressed，
   panel-icons-guard 数 `[data-ic]` —— span 两条都不进（也不给 aria-pressed，它不是开关）。 */
{
  const host = document.getElementById('env');
  const panel = document.getElementById('drawer-content');
  const GROUPS = [
    ['env', '环境'], ['scene', '景致'], ['view', '导览'], ['out', '留影'],
  ];
  if (host && panel && !document.getElementById('env-groups')){
    const nav = document.createElement('nav');
    nav.id = 'env-groups';
    nav.setAttribute('role', 'tablist');
    nav.setAttribute('aria-label', '面板分组跳转');
    for (const [key, label] of GROUPS){
      const sp = document.createElement('span');
      sp.setAttribute('role', 'button');
      sp.setAttribute('tabindex', '0');
      sp.dataset.g = key;
      sp.textContent = label;
      nav.appendChild(sp);
    }
    /* 导航贴在面板顶边之上 6px：#env 是 48px 的锚点、面板向上弹出，
       所以 left 对齐面板左缘、bottom = (env 底 - 面板顶) + 6。展开会改面板高度
       （窄屏滚动区高度随内容），所以每次展开与 resize 都重量一次。 */
    const place = () => {
      /* ⚠️ 必须读**布局值**，不能读 getBoundingClientRect()：面板入场有
         `transform:translateY(10px) scale(.985)`，rect 给的是缩放/位移过的盒子
         （实测过渡期算出的 bottom 比末态小 12px，导航下沿压进面板 6px、盖住「时段」行）。
         offsetLeft / offsetHeight / getComputedStyle(...).bottom 都是已用值，不吃 transform。
         #env 是 fixed 的包含块，面板 bottom:calc(100% + 10px)（窄屏 +12px）——
         getComputedStyle 会把这个 calc 直接给成 px，两种版式不用分支。 */
      const pb = parseFloat(getComputedStyle(panel).bottom) || 58;
      nav.style.left = Math.max(0, panel.offsetLeft) + 'px';
      nav.style.bottom = Math.round(pb + panel.offsetHeight + 6) + 'px';
    };
    const go = (sp) => {
      const row = document.querySelector(`#env .row[data-group="${sp.dataset.g}"]`);
      if (!row) return;
      const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
      row.scrollIntoView({ block: 'nearest', behavior: reduce ? 'auto' : 'smooth' });
      for (const el of nav.children) el.classList.remove('on');
      sp.classList.add('on');
      clearTimeout(go.timer);
      go.timer = setTimeout(() => sp.classList.remove('on'), 1200);
    };
    nav.addEventListener('click', (e) => {
      const sp = e.target.closest('span[role="button"]');
      if (sp) go(sp);
    });
    nav.addEventListener('keydown', (e) => {
      /* span 不是原生按钮 ⇒ Enter/Space 必须自己接（无障碍键盘可达） */
      if (e.key !== 'Enter' && e.key !== ' ') return;
      const sp = e.target.closest('span[role="button"]');
      if (!sp) return;
      e.preventDefault();
      go(sp);
    });
    host.appendChild(nav);
    /* 面板每次展开后重量一次：展开态才有 rect（收起态也有，但窄屏展开会启用滚动、
       高度可能被 max-height 夹住，place 两者都覆盖）。用 MutationObserver 而不是
       改 main.js 的 setOpen —— 那是别的文件的写域。 */
    new MutationObserver(() => { if (host.classList.contains('expanded')) place(); })
      .observe(host, { attributes: true, attributeFilter: ['class'] });
    addEventListener('resize', () => { if (host.classList.contains('expanded')) place(); });
  }
}
}

function installEnvIcons(){
/* ══ 按钮图标（2026-10-06 老黄："所有按钮都学灯会一样，文字+中式小图标来呈现，形成统一的格式
      和布景"）═══════════════════════════════════════════════════════════════════════
   一张表 + 一遍遍历把 `data-ic` 打到每个按钮上，图标由 CSS 的 ::before 画出来（见 index.html）。
   ⚠️ **不改 DOM 结构、不加子元素** ⇒ 按钮的 textContent 仍是纯标签文字，
      各探针按文字认按钮的口径（panel-check2 / _ui-click-diag 等）一位不变。
   图标统一取"淡墨印记"一族的几何/花卉符号（与既有的 ▸ ✦ ▽ 同风格），不用彩色 emoji。
   ⚠️ 图标字形**不许和按钮标签里已有的字符重复**：`巡游▸`/`流转▸`/`长曝▽` 这些标签自带一个
      状态指示符，若图标也用同一个字形，就成了"▸ 巡游▸"这种叠字（2026-10-07 上色后更明显：
      前面是彩色 ◈、后面还跟着一个墨色 ▸）。
      ⇒ act:tour 用 ◈（不是标签里出现过的字符）；act:random 原用 ✦ 而标签「偶得✦」也带 ✦，
      留档图上照样读成"重复的四角星"（✷ 与 ✦ 在 11px 下看不出差别）⇒ **把标签的 ✦ 去掉**
      （它只是装饰，不是状态），改成与邻居一致的两字名「偶得」，星形只留给彩色图标。
      门禁 probe/panel-icons-guard.mjs 有一条专门守"textContent 含 data-ic 字形即报红"。 */
{
  const ICON = {
    'season:spring': '❀', 'season:summer': '☀', 'season:autumn': '❦', 'season:winter': '❄',
    'weather:clear': '☼', 'weather:storm': '☂', 'weather:afterrain': '◠', 'weather:snow': '❄', 'weather:mist': '≋',
    'weather:drizzle': '⁘', 'weather:snowclear': '✳',
    'act:blind': '⌇', 'act:festival': '◍', 'act:fireworks': '✺', 'act:fish': '◔', 'act:meteor': '☄',
    'quality:auto': 'Ａ', 'quality:high': 'Ｈ', 'quality:balanced': 'Ｂ', 'quality:performance': 'Ｐ',
    'view:rainbow': '◠', 'view:hero': '▲', 'view:stele': '◆', 'view:hall': '⌂', 'view:pavilion': '◇', 'view:overview': '◎',
    'view:plumRed': '✿', 'view:plumYellow': '✽', 'view:stable': '❖', 'view:stableNear': '⌂',
    'act:season-demo': '❁', 'act:tour': '◈', 'act:reel': '◔', 'act:random': '✷',
    'act:shot': '▤', 'act:long': '✧', 'act:sound': '♪', 'act:seasons': '▦',   // 四联：2×2 格栅，与标签文字不重复
  };
  for (const b of envEl.querySelectorAll('button')){
    const d = b.dataset;
    const key = d.axis ? d.axis + ':' + d.v
              : d.act ? 'act:' + d.act
              : d.view ? 'view:' + d.view
              : d.quality ? 'quality:' + d.quality : '';
    if (key && ICON[key]) b.dataset.ic = ICON[key];
  }
}
}

function installSndVolFill(){
/* ── 留影行的音量滑杆（#sndVol）：与时段条共用"已过段暖色填充"的同一套视觉 ──
   2026-10-06 老黄第 6 条反馈要求两个滑杆视觉统一（一致性），而"已过段"是纯 CSS
   用 `background-size: calc(... var(--r) ...)` 裁出来的 ⇒ 需要一个 --r。
   时段条的 --r 由 placeHourTip/syncEnvUI 写；音量滑杆没有别的写入方（11-loop 只把
   它的值送进 Snd.setVolume），所以在这里补一个**只写 CSS 变量**的监听器。
   ⚠️ 与 11-loop 的 input 监听器互不干扰（同一个 input 可以挂多个 input 监听），
      本监听器不改 value、不碰音量，只重算填充比例。 */
const sndVol = document.getElementById('sndVol');
function syncSndVolFill(){
  if (!sndVol) return;
  const max = parseFloat(sndVol.max) || 100;
  const v = Math.max(0, Math.min(max, parseFloat(sndVol.value) || 0));
  sndVol.style.setProperty('--r', (v / max).toFixed(4));
}
if (sndVol){
  sndVol.addEventListener('input', syncSndVolFill);
  syncSndVolFill();                  // 初始态（value=100 ⇒ 整条暖色）
}
}

export function installEnvAuxUi(){ installEnvGroups(); installEnvIcons(); installSndVolFill(); }

/* 批一百零四：envEl click 原样搬入（依赖经 ctx 注入） */
function installEnvClick(ctx){
envEl.addEventListener('click', (e)=>{
  const b = e.target.closest('button');
  if (!b || b.disabled) return;
  /* polish12 · A4：灰天气按钮（aria-disabled）点击/回车/空格 ⇒ 不切天气，只说原因 */
  /* polish14 · V6：原因后补一句出路（只说"不行"小白会卡住）；?viewer=0 退回只说原因 */
  if (b.getAttribute('aria-disabled') === 'true'){ if (b.title) HOOKS.feedback?.(b.title + (ctx.VIEWER_OFF_ENV ? '' : '，试试别的天气'), 'hint'); return; }
  /* polish11 · T3 接口：B 线在 QOS.setMode(mode, opts) 里按 opts.via === 'ui' 决定要不要 toast
     「画质：均衡」。不传这一项，那条反馈永远不出现（且可选链会静默吞掉，不报错）。 */
  if (b.dataset.quality){ HOOKS.setQuality?.(b.dataset.quality, { via: 'ui' }); return; }
  /* 动作按钮（明信片/音景）没有 data-axis，先于环境轴处理，避免落进 setEnv 的非法告警 */
  if (b.dataset.act === 'walk'){ HOOKS.walk?.(); return; }
  /* 复制链接（第 4 批）：排在"导览类按钮先退步行"之前 —— 步行中复制的就是步行视角，不该被这一下踢出步行 */
  if (b.dataset.act === 'share'){ HOOKS.shareLink?.(); return; }
  if (b.dataset.view || ['tour','season-demo','random'].includes(b.dataset.act)) HOOKS.walkExit?.();
  if (b.dataset.act === 'shot'){ HOOKS.postcard?.(); return; }
  if (b.dataset.act === 'long'){ HOOKS.longExposure?.(); return; }
  if (b.dataset.act === 'seasons'){ HOOKS.postcardSeasons?.(); return; }   // 四季四联（同一机位连拍春夏秋冬）
  /* polish16：分享这张画。与「明信片」同一条生成路径，只是分流到 share / 剪贴板而不是下载 */
  if (b.dataset.act === 'shareimg'){ HOOKS.sharePostcardImage?.(); return; }
  if (b.dataset.act === 'sound'){ HOOKS.sound?.(); ctx.syncEnvUI(); return; }
  if (b.dataset.act === 'reel'){ ctx.toggleReel(); return; }   // 时光流转（按钮态由 toggleReel 自己同步）
  if (b.dataset.act === 'random'){ ctx.seasonDemoUserTakeover(); HOOKS.randomScene ? HOOKS.randomScene() : ctx.randomScene(); return; }
  if (b.dataset.act === 'festival'){ toggleFestival(); return; }   // 上元灯会：一键开关（按钮态由 toggleFestival 自己同步）
  if (b.dataset.act === 'fireworks'){ ctx.toggleFireworksScene(); return; }   // 看烟花：两档开关（2026-10-06 由 data-view 改成 data-act）
  if (b.dataset.act === 'meteor'){ ctx.toggleMeteorScene(); return; }         // 看流星雨：两档开关（2026-10-10）
  if (b.dataset.act === 'blind'){ HOOKS.blind?.(); ctx.syncEnvUI(); return; }   // 珠帘卷起/放下（状态在 14-props）
  /* 鱼趣（2026-10-06 老黄："功能和鼠标点击池水投入鱼食效果一样，只不过鼠标点击是用户主动选择
     位置，但这个按钮是鱼食掉落在池塘中的随机位置"）：与"点池水撒饵"走**同一个产品函数**
     （11-loop 在 pointerdown 里调 dropBait），这里经 HOOKS.feedBait 转发；位置取池内随机点 ——
     池心世界 (0, 3)、半径 1.6~3.6 稳稳在池里（dropBait 自己还会按岸线 0.95 夹紧，越界也安全）。
     运行期交互用 Math.random 是允许的（铁律 1 的"运行期效果"一档，与涟漪/音景同族）。 */
  if (b.dataset.act === 'fish'){
    const a = Math.random() * Math.PI * 2, r = 1.6 + Math.random() * 2.0;
    HOOKS.feedBait?.(Math.cos(a) * r, 3.0 + Math.sin(a) * r);
    /* 回执（polish11 · T3）：点水面撒饵本来就有 toast（11-loop 的 pointerdown 分支），
       按钮这条路一直没有 ⇒ 触屏用户点了毫无动静。契约 HOOKS.feedback(msg, kind)，
       kind 缺省 'info'；11c-ux 未接线时可选链静默跳过（两条并行线不互相阻塞）。 */
    HOOKS.feedback?.('投饵惊鲤 · 水波漾开，锦鲤循声而来');   // polish12 · A4：与点水面那条（11c-ux）同文案
    return;
  }
  if (b.dataset.act === 'season-demo'){ ctx.toggleSeasonDemo(); return; }
  /* P2-2 巡游开关：巡游中按任意导览/环境按钮都先停巡游（接管语义），再执行本意 */
  if (b.dataset.act === 'tour'){ ctx.seasonDemoUserTakeover(); TOUR.on ? tourStop() : tourStart(); return; }
  if (b.dataset.view || b.dataset.axis) ctx.seasonDemoUserTakeover();
  if (TOUR.on && (b.dataset.view || b.dataset.axis)){ tourStop(); HOOKS.feedback?.('已停止巡游'); }   // polish12 · A4
  if (ctx.REEL.on && b.dataset.axis === 'time'){ ctx.toggleReel(); HOOKS.feedback?.('已停止时光流转'); }   // 手动选时段 = 接管，停时光流转
  if (b.dataset.view){
    /* ⚠️ 「看烟花」已改成 data-act 的两档开关（2026-10-06，见 toggleFireworksScene）——
       这里原来那段"点 data-view='fireworks' 就设 冬·夜·晴 再飞"的代码已随之删除，
       别再往 data-view 里加烟花逻辑。 */
    /* 同理（2026-10-06）：「看彩虹」也必须是**一键成立**的 —— 虹只在 **雨后初晴 + 白天** 出现
       （夜里按 uStarAmount 门控自动消失；其它天气为 0）。默认状态是 夏·正午，用户点它本意是
       "我要看那道拱"，不是"我只想挪相机" ⇒ 先把时段与天气设好再飞。
       季节**不动**（虹与季节无关，别顺手改）；时段取**暮色**（ENV_TIME 的 rainbowMul 在暮色
       最大、且 afterrain-guard 的参照实测都在暮色）。 */
    if (b.dataset.view === 'rainbow'){
      ctx.applyState({ time: 'dusk', weather: 'afterrain' }, { via: 'ui' });   // 换场景 ⇒ 三个景一起收（applyState 负责）
      HOOKS.feedback?.('看彩虹 · 已换到暮色雨后初晴');   // polish12 · A4：替用户改了时段天气，要说出来
    }
    /* ── 「红梅」「腊梅」同理（2026-10-08 · 老黄："这两颗梅花树我就怎么都不能拉近镜头看到细节"）──
       梅是**冬季开花**（plumBlossomShow 冬 1.0 / 夏 0），默认状态是夏 ⇒ 飞过去只会看到一株
       长满绿叶的树（实测留档图判读"没拍到梅花，中央是一团深绿色叶球"）。
       机位的名字承诺了"看梅"，就必须把那个体验所需的状态设好 ——
       ⇒ 只把**季节**设成冬（花就在），**天气/时段不动**（他可能就是想在"银装素裹"或夜里看梅，
         替他改天气反而会毁掉他要的场景）。 */
    if (b.dataset.view === 'plumRed' || b.dataset.view === 'plumYellow'){
      /* 2026-10-30 花历：腊梅深冬（1/22）开、红梅早春（2/25）开，季节按钮仍落在"冬"，只是 doy 各取花期。 */
      ctx.applyState({ season: 'winter', doy: PLUM_VIEW_DOY[b.dataset.view] }, { via: 'api' });
      HOOKS.feedback?.('看梅 · 已换到冬季花期');   // polish12 · A4
    }
    // 人工选机位接管开场：updateIntro 排在飞行之后，否则下一帧会覆盖刚选择的镜头。
    introCancel();
    /* polish16：选完机位收起面板，把画面让给镜头（细节见 closeDrawerSoon / CLOSE_VIEW_AFTER_PICK 的注释）。
       延时 220ms 在相机飞行开始之后才收，用户先看到"镜头动了"再看到"面板让开"，不会觉得点了没反应。
       ⚠️ 前面必须 `typeof` 判一手：probe/runtime-edge-unit.mjs 会把本段源码**切片**进一个只定义了
       b / introCancel / gotoViewpoint / showManualCaption 的裸 VM 里执行，裸引用新标识符会 ReferenceError。 */
    if (typeof ctx.CLOSE_VIEW_AFTER_PICK !== 'undefined' && ctx.CLOSE_VIEW_AFTER_PICK && typeof ctx.closeDrawerSoon === 'function') ctx.closeDrawerSoon();
    gotoViewpoint(b.dataset.view); ctx.showManualCaption(b.dataset.view); return;
  }
  /* 选"狂风暴雨"自动开启音景 —— 合并后暴雨带闪电，而闪电的核心观感之一就是雷鸣，
     没有声音等于没做一半。浏览器要求音频必须由用户手势创建，这次点击正好是手势。
     （雨后初晴不需要：它的彩虹是视觉，不需要开音景。） */
  if (b.dataset.axis === 'weather' && b.dataset.v === 'storm' && !HOOKS.soundState?.()){
    HOOKS.sound?.(); HOOKS.feedback?.('暴雨带雷声 · 已自动打开音景');   // polish12 · A4
  }
  /* ⚠️ 换场景 ⇒ 三个"景"一起收：灯会收起 / 烟花与流星雨都结束
     （2026-10-06 定的规矩，2026-10-11 起对三个景一视同仁：**切任何环境轴 = 结束当前的景**）。
     为什么要显式做一次：setEnv 内部只在"真的改了轴"时收灯会，**同值点击**这里也要收。 */
  /* applyState 的 'ui' 策略 = 同值点击也照收（收场景在同值早退之前）。 */
  ctx.applyState({ [b.dataset.axis]: b.dataset.v }, { via: 'ui' });
  ctx.syncEnvSoon();          // 换天气可能让门控翻面（烟花/流星）⇒ 按钮态延后对齐
});
}

/* 批一百零四：keydown 快捷键原样搬入（依赖经 ctx 注入） */
function installEnvKeys(ctx){
addEventListener('keydown', (e)=>{
  /* 别抢浏览器/编辑器快捷键：Ctrl+S、Cmd+R 之类必须原样放行；
     输入框里打字、输入法组合中、长按重复，也都不该切天气。 */
  if (e.ctrlKey || e.metaKey || e.altKey || e.repeat || e.isComposing) return;
  const el = e.target;
  if (el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.isContentEditable)) return;
  if (['0','Home','t','T','y','Y','x','X','z','Z'].includes(e.key)) HOOKS.walkExit?.();
  if (e.key === '0' || e.key === 'Home'){ tourUserTakeover(); ctx.seasonDemoUserTakeover(); resetCamera(); return; }   // 视角复位
  if (e.key === 'p' || e.key === 'P'){ HOOKS.postcard?.(); return; }     // 明信片
  if (e.key === 't' || e.key === 'T'){ ctx.seasonDemoUserTakeover(); TOUR.on ? tourStop() : tourStart(); return; }  // P2-2 巡游开关
  if (e.key === 'y' || e.key === 'Y'){ ctx.toggleSeasonDemo(); return; }
  /* 时光流转用 L：R 已经是「冬」，QWER 四键被季节占满，别抢。 */
  if (e.key === 'l' || e.key === 'L'){ ctx.toggleReel(); return; }
  /* 偶得随机景色：X（离右手位近，且未被占用） */
  if (e.key === 'x' || e.key === 'X'){ HOOKS.randomScene ? HOOKS.randomScene() : ctx.randomScene(); return; }
  if (e.key === 'z' || e.key === 'Z'){                                // 导览：巡览下一个机位
    tourUserTakeover();                                               // P2-2：巡游中按 Z = 接管，先停再走
    ctx.seasonDemoUserTakeover();
    const ids = VIEWPOINTS.map(v => v.id);
    const cur = VIEWPOINTS.findIndex(v => Math.abs(v.pos.x - camera.position.x) < 0.6
                                       && Math.abs(v.pos.z - camera.position.z) < 0.6);
    const nid = ids[(cur + 1 + ids.length) % ids.length];
    gotoViewpoint(nid); ctx.showManualCaption(nid);
    return;
  }
  if (e.key === 'm' || e.key === 'M'){                                // 音景开关（按钮态同步）
    HOOKS.sound?.();
    ctx.syncEnvUI();
    return;
  }
  /* 竹帘卷起/放下：C（Curtain，2026-10-05 老黄要的"升起和放下"） */
  if (e.key === 'c' || e.key === 'C'){ HOOKS.blind?.(); ctx.syncEnvUI(); return; }
/* 2026-10-06 陈设行四键（老黄："所有按钮全部配置快捷键，但平时都隐藏"）：
   D 灯会 / V 烟花 / B 彩虹 / N 鱼趣。均与按钮走**同一条分支**（直接派发 click），
   避免"快捷方式与按钮两条实现"这种日后会分家的写法。 */
if (e.key === 'd' || e.key === 'D'){ document.querySelector('[data-act="festival"]')?.click(); return; }
if (e.key === 'v' || e.key === 'V'){ document.querySelector('[data-act="fireworks"]')?.click(); return; }
if (e.key === 'b' || e.key === 'B'){ document.querySelector('[data-view="rainbow"]')?.click(); return; }
if (e.key === 'n' || e.key === 'N'){ document.querySelector('[data-act="fish"]')?.click(); return; }
/* 2026-10-06 补齐剩余快捷键（老黄："所有按钮全部配置快捷键"）：
   ⚠️ 数字 **1~4 已被「时段」占用**（下面 time 的 map），别拿来当机位键。
   ⇒ 5~9 = 导览五个机位（顺序与面板/VIEWPOINTS 一致：立峰/云根近观/远香堂/荷风四面/全园）；
     Shift+1~4（键盘上是 ! @ # $）= 画质四档（自动/高/均衡/性能）。
   两条都走"派发 click"这同一条路径，不另写一套实现。 */
if (e.key >= '5' && e.key <= '9'){
  const id = ['hero', 'stele', 'hall', 'pavilion', 'overview'][+e.key - 5];
  document.querySelector('[data-view="' + id + '"]')?.click(); return;
}
/* 2026-10-08 两个看梅机位：`,` 红梅 / `.` 腊梅
   （5~9 已给前五个机位、0/Home 是复位 ⇒ 取右手边这两个相邻键）。 */
if (e.key === ',' || e.key === '<'){ document.querySelector('[data-view="plumRed"]')?.click(); return; }
if (e.key === '.' || e.key === '>'){ document.querySelector('[data-view="plumYellow"]')?.click(); return; }
/* 2026-10-09 马厩机位：`/`（接着 `.` 往右一个键，与"机位键在右手边一排"的约定一致）。
   ⚠️ 用 e.key === '/' 判 —— 中文输入法/不同键盘布局下 e.key 仍稳定为 '/'。 */
if (e.key === '/'){ document.querySelector('[data-view="stable"]')?.click(); return; }
/* 2026-10-10 厩内近观：`'`（`/` 的右邻；`;` 已给流星雨 ⇒ 再用它右邻，保持"机位/场景键
   在右手边一排"的约定）。 */
if (e.key === "'" || e.key === '"'){ document.querySelector('[data-view="stableNear"]')?.click(); return; }
/* 2026-10-10 流星雨：`;`（接着 `/` 往右一个键，与"机位/场景键在右手边一排"的约定一致）。 */
if (e.key === ';' || e.key === ':'){ document.querySelector('[data-act="meteor"]')?.click(); return; }
if (e.key === '!' || e.key === '@' || e.key === '#' || e.key === '$'){
  /* polish12 · A3：带 {via:'ui'}，跟点面板按钮（1172 行）走同一条路。
     为什么：不带 via 时 setQuality 当成程序内部调用，不出回执，用户按了 Shift+数字看不到任何反应。 */
  HOOKS.setQuality?.(['auto', 'high', 'balanced', 'performance']['!@#$'.indexOf(e.key)], { via: 'ui' }); return;
}
  const map  = { '1':'morning', '2':'noon', '3':'dusk', '4':'night' };
  const smap = { q:'spring', w:'summer', e:'autumn', r:'winter' };
  /* 2026-09-28：'阴霾暗沉'从菜单收起（老黄："和薄雾感官上太一致，保留薄雾"）——
     d 键空出；预设数据保留（mist-guard 仍可直调 setEnv 测试雾管线），想恢复一条线的事。 */
  /* 2026-09-30：'电闪雷鸣'并入'狂风暴雨'（老黄："这两个场景可以合并，空出一个格子"）
     ⇒ h 键空出，'j' 改为新场景「雨后初晴」。 */
  /* 2026-10-30：H = 细雨（梅雨 / 春雨 / 冷雨，按日期叫）、K = 雪霁（仅冬季）。
     面板按钮要等 index.html 加 data-axis="weather" data-v="drizzle" / "snowclear"，syncEnvUI 与图标表已就位。 */
  const wmap = { a:'clear', s:'storm', j:'afterrain', f:'snow', g:'mist', h:'drizzle', k:'snowclear' };
  const hit = map[e.key] || smap[e.key.toLowerCase()] || wmap[e.key.toLowerCase()];
  if (!hit) return;
  ctx.seasonDemoUserTakeover();
  if (map[e.key])  ctx.applyState({ time: hit }, { via: 'key' });
  else if (smap[e.key.toLowerCase()]) ctx.applyState({ season: hit }, { via: 'key' });
  else if (ctx.weatherAllowed(hit)){
    if (hit === 'storm' && !HOOKS.soundState?.()){ HOOKS.sound?.(); HOOKS.feedback?.('暴雨带雷声 · 已自动打开音景'); }   // 同点击：选暴雨自动开音景（它带雷声）
    ctx.applyState({ weather: hit }, { via: 'key' });
  } else HOOKS.feedback?.(weatherMutexReason(hit, ctx.ENV.season) || '此季不宜此天气', 'hint');   // polish12 · A4：键盘按到非法组合也说原因
});
}

export function initEnvUi(ctx){
function placeHourTip(hour){
  const tip = document.getElementById('hourReadout');
  const track = document.getElementById('timeTrack');
  if (!tip || !track) return;
  const r = Math.max(0, Math.min(24, hour)) / 24;
  track.style.setProperty('--r', r.toFixed(4));
  tip.textContent = fmtHour(hour);
}

function syncEnvUI(){
  envEl.querySelectorAll('button').forEach(b=>{
    /* 动作按钮（明信片/音景/巡游/时光流转）无 data-axis：不参与环境轴状态同步 ——
       否则 ENV[undefined]===undefined 恒真，它们初始就被错误点亮 .on 高亮。
       ⚠️ 这里**必须**补齐 aria-pressed（不能跳过 data-act 的那几个）：
       smoke 断言「所有 env 按钮 aria-pressed 齐全」，动作按钮的初始属性正是靠
       这里补上的，漏一个就红。开关类（音景/巡游/流转/灯会）的真实按下态由各自的
       toggle* 维护；环境轴切换时本函数会把普通动作按钮归零，而灯会是与时段正交的第 4 层，
       必须继续保留自身状态。 */
    if (b.dataset.act === 'festival'){
      b.setAttribute('aria-pressed', ctx.ENV.festival ? 'true' : 'false');
      return;
    }
    /* 「看烟花」两档开关（2026-10-06）：按下态 = 画面里**真的在放**（fireworksState().on），
       不是内部标志 —— 用户自己改天气/换季时它会自动灭，按钮永不说谎。 */
    if (b.dataset.act === 'fireworks'){
      const on = !!(fireworksState && fireworksState().on);
      b.classList.toggle('on', on);
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
      return;
    }
    /* 「看流星雨」两档开关（2026-10-10）：同款 —— 按下态 = 画面里**真的在放**
       （meteorState().on 是门控结果：夜色够深 + 天气晴/雨后初晴）⇒ 用户自己换天气时按钮自动灭。 */
    if (b.dataset.act === 'meteor'){
      const on = !!(meteorState && meteorState().on);
      b.classList.toggle('on', on);
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
      return;
    }
    if (b.dataset.act === 'blind'){
      const up = !!HOOKS.blindState?.();
      b.classList.toggle('on', up);
      b.setAttribute('aria-pressed', up ? 'true' : 'false');
      /* ⚠️ 2026-10-06 老黄："陈设这一行所有按钮名称全部改为两个字：珠帘-灯会-烟花-彩虹-鱼趣"
         ⇒ 标签**不再随状态改写**（原来这里是 up ? '放帘' : '卷帘'），恒定显示"珠帘"，
         卷/放两态由 .on 高亮 + aria-pressed + title 表达（与其它按钮同格式）。 */
      return;
    }
    if (b.dataset.act === 'sound'){
      const on = !!HOOKS.soundState?.();
      b.classList.toggle('on', on);
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
      return;
    }
    if (b.dataset.act === 'season-demo'){
      b.setAttribute('aria-pressed', ctx.SEASON_DEMO.on ? 'true' : 'false');
      return;
    }
    if (b.dataset.quality){
      const q = HOOKS.qualityState?.();
      const on = (q?.mode || 'auto') === b.dataset.quality;
      b.classList.toggle('on', on);
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
      return;
    }
    if (!b.dataset.axis){ b.setAttribute('aria-pressed', 'false'); return; }
    const axis = b.dataset.axis, v = b.dataset.v;
    b.classList.toggle('on', ctx.ENV[axis] === v);
    /* aria-pressed（P1-8）：所有 env 按钮都是 toggle 语义，选中态对读屏可感知 */
    b.setAttribute('aria-pressed', b.classList.contains('on') ? 'true' : 'false');
    if (axis === 'weather'){
      const why = weatherMutexReason(v, ctx.ENV.season);
      /* polish12 · A4 修：不用原生 disabled（Chromium 153 下 disabled 按钮收不到真实 pointer/click，原因提示发不出）。
         改用 aria-disabled：读屏仍知不可用；tabindex=-1 保持原 Tab 顺序不变（取舍：键盘不停留灰钮，键盘路径由快捷键 1697 行给原因）。 */
      b.disabled = false;
      if (why){ b.setAttribute('aria-disabled', 'true'); b.setAttribute('tabindex', '-1'); }
      else { b.removeAttribute('aria-disabled'); b.removeAttribute('tabindex'); }
      b.title = why || '';                       // 悬停给出原因（原生 tooltip，零成本）
    }
  });
  /* 滑杆跟 ENV.hour 对齐（时段按钮把 hour 拉回锚点时，滑杆位置同步走） */
  const hs = document.getElementById('hourSlider');
  if (hs && Math.abs(parseFloat(hs.value) - ctx.ENV.hour) > 0.05){
    hs.value = ctx.ENV.hour;
    placeHourTip(ctx.ENV.hour);
  }
  /* 2026-09-29 合并时段条：读数气泡 = 拖动提示，钉在滑块正上方跟随移动
     （老黄："拖动的时候具体时间要跟随进度条，提示用户拖到的时间点"）
     ⚠️⚠️ 2026-10-06（第 6 条反馈）：气泡的**位置**改由 CSS 一处负责 ——
       `left: calc((100% - var(--thumb)) * var(--r) + var(--thumb)/2)`
       （球径 = CSS 变量 --thumb，桌面 18px、触屏档 26px，与 thumb 同值）。
       旧的这里写的是 `tip.style.left = ratio*100 + '%'`，那是"占整条百分比"，
       与"圆球中心"差半个球径，越靠右偏得越多（实测 21.5 时偏 11px，老黄截图里
       气泡就是压在圆球右边）。inline 样式优先级最高，会把上面那条 CSS 公式整个盖掉，
       所以这里必须先把它清掉、只负责写入 CSS 变量 --r（与 placeHourTip 同一套口径）。 */
  const tip = document.getElementById('hourReadout');
  if (tip){
    if (tip.style.left) tip.style.removeProperty('left');   // 清掉旧口径留下的 inline left（幂等）
    const tr = document.getElementById('timeTrack');
    if (tr) tr.style.setProperty('--r', (Math.max(0, Math.min(24, ctx.ENV.hour)) / 24).toFixed(4));
    tip.textContent = fmtHour(ctx.ENV.hour);
  }
}

installEnvClick(ctx); installEnvKeys(ctx);
return { placeHourTip, syncEnvUI: syncEnvUI };
}
