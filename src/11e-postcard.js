// 11e-postcard: 明信片队列（普通 / 长曝光 / 四季四联）—— 2026-11-28 从 11-loop.js 原样移出（polish3 拆大循环第 2 步）。
/* 搬家纪律（与 11d-sound 同款）：
   · 函数正文逐字搬家；唯一改写：两个可变导出绑定（2b-wind 的 `export let windClock`、01-materials 的
     `export let waterSurface`）改走注入的取值函数 getWindClock() / getWaterSurface() —— 按值注入会拍成快照。
   · 所有依赖（ENV、composer、renderer、天空/彩虹网格、setEnv/settleEnv …）由 11-loop 参数注入，
     本模块零 import ⇒ 不进 ESM 求值图的中段，求值顺序不变。
   · createPostcards() 在 11-loop 原明信片段位置调用；工厂体只建 LXP 常量与 _seasonsLayout 空槽，
     不消耗 Math.random（印章斑驳 / 胶片颗粒的随机只在用户拍照时发生，与搬家前一致）。
   · 2026-12-07 闲章可自定：印文 / 朱白由注入的 getSeal() 在钤印时取；排版是本文件导出的纯函数 sealLayout。
   · 11-loop 保留同名导出包装（queuePostcard / longExposureData / seasonsLayout …），HOOKS 与门禁入口不变。 */

/* polish14 · M1/M4：唯一的例外 import —— 12j 是纯函数模块（只依赖零依赖的 12h-solar，不碰 THREE/DOM、
   不消耗 Math.random），提前求值不改变任何场景状态。逃生口 ?viewer=0 ⇒ 题款与「今日所遇」都不画。 */
import { solarTermOf, parseRealSeasonParam } from './12j-solarterm.js';
import { VIEWER_ON, TODAY_KEY } from './00c-ux.js';
/* 「今日所遇」由 11c-ux 写入（键名两边一致）；只认本机当天，跨日即作废。VIEWER_ON / TODAY_KEY 见 00c-ux */
const localYmd = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
/* 两个纯函数导出（2026-12-09 · polish15）：此前它们只以内联形式存在 ⇒ 只有像素门禁看得见，
   文本断言为零。抽成带参数的纯函数后 node 单测可以直接钉住"题款一行写什么"。
   ⚠️ 不读模块外的可变状态：date / 原始串 / 已解析对象都从参数进，浏览器里由下面两个包装补上。 */
export function termLineOf(date){
  try {
    const st = solarTermOf(date);
    return `${st.name} · ${st.houText}`;
  } catch { return ''; }
}
export function todayEventsOf(parsed, todayYmd){
  /* parsed = JSON.parse(localStorage[TODAY_KEY]) 的结果；跨日 / 坏值 ⇒ 空数组 */
  return parsed && parsed.d === todayYmd && Array.isArray(parsed.e) ? parsed.e.slice(0, 3) : [];
}
/* 今日所遇满 N 事 ⇒ 明信片上再钤一枚「今日」小印（polish16）。纯函数，单测直接钉。
   为什么是 3 而不是"集齐 6 种"：logToday 里雨和雪是 `if / else if` 互斥的，
   同一天不可能既听雨又赏雪 —— 6 种全齐**在物理上做不到**。3 是"今天确实逛出了点东西"。
   `?stamp=0` 关掉（逃生口），`?viewer=0` 由调用方整段不装。 */
export const TODAY_STAMP_AT = 3;
export function shouldStampToday(ev, { off = false, at = TODAY_STAMP_AT } = {}){
  if (off) return false;
  return Array.isArray(ev) && ev.length >= at;
}
/* 存图/分享走哪条路 —— 纯函数，入参是**能力探测结果**而不是环境本身：
   `{ canShareFiles, canShare, canClipboardImg }`。这样单测不用假装 navigator。
   优先级：share 带文件（手机上能直接"存相册 / 发微信"）> 复制图到剪贴板 > 下载。
   ⚠️ 桌面 Chrome 的 navigator.share 存在，但对 files 返回 false —— 所以判据必须是
      canShareFiles 而不是 `'share' in navigator`，否则桌面上会弹出一个很怪的系统面板。 */
export function pickSavePath(caps){
  const c = caps || {};
  if (c.canShareFiles) return 'share';
  if (c.canClipboardImg) return 'clipboard';
  return 'download';
}
function todayEvents(){
  try { return todayEventsOf(JSON.parse(localStorage.getItem(TODAY_KEY) || 'null'), localYmd(new Date())); }
  catch { return []; }
}
function termLine(){
  try {
    const { date } = parseRealSeasonParam(location.search);   // ?jieqiDate= 钉日（复现用），否则今天
    return termLineOf(date || new Date());
  } catch { return ''; }
}

/* ══ 明信片 ══
   渲染画布本来就不含 DOM 覆盖层（面板/统计都是 HTML 元素），无需隐藏界面。
   ⚠️ 画布没有 preserveDrawingBuffer：缓冲在合成后随时可能失底。
   所以 postcardData **先亲自渲一帧**再取像素 —— 任何时刻调用都保证新鲜，
   代价只是用户点按钮时多渲一帧（按需开销，可忽略）。 */
/* ══ 闲章排版（2026-12-07 · 纯函数，node 单测见 probe/postcard-module-unit.mjs）══
   坐标以印面边长为 1、印心为原点；x 向右、y 向下（与 canvas 同向）。fs = 字号 / 印边长，
   sy = 纵向拉伸（篆刻三字印右列一字要独占一整列，读成"长字"）。
   篆刻读序：自右而左、自上而下 ——
     1 字：居中大字；
     2 字：竖排一列（尺寸与改版前固定「云根」逐字一致：字号 0.42、行距 0.46 ⇒ 默认印面像素不变）；
     3 字：右一（拉长占满一列）左二；
     4 字：田字，右上 → 右下 → 左上 → 左下。
   入参应已清洗（00c-ux sanitizeSealText）；这里再兜一道：截 4 字，空串 ⇒ 空数组。 */
export function sealLayout(text){
  const chs = Array.from(String(text || '')).slice(0, 4);
  const n = chs.length;
  if (n === 1) return [{ ch: chs[0], x: 0, y: 0, fs: 0.58, sy: 1 }];
  if (n === 2) return chs.map((ch, i) => ({ ch, x: 0, y: (i - 0.5) * 0.46, fs: 0.42, sy: 1 }));
  if (n === 3) return [
    { ch: chs[0], x: 0.165, y: 0, fs: 0.33, sy: 1.8 },
    { ch: chs[1], x: -0.165, y: -0.165, fs: 0.33, sy: 1 },
    { ch: chs[2], x: -0.165, y: 0.165, fs: 0.33, sy: 1 },
  ];
  if (n === 4) return [
    { ch: chs[0], x: 0.165, y: -0.165, fs: 0.33, sy: 1 },
    { ch: chs[1], x: 0.165, y: 0.165, fs: 0.33, sy: 1 },
    { ch: chs[2], x: -0.165, y: -0.165, fs: 0.33, sy: 1 },
    { ch: chs[3], x: -0.165, y: 0.165, fs: 0.33, sy: 1 },
  ];
  return [];
}

function makeSeasonPostcardTools({ ENV, ENV_SEASON, renderer, composer, setEnv, settleEnv, applyState, timeLabelNow, weatherTag, drawSeal, fb, markBusy, onPreview }){
/* ══ 四季四联明信片（2026-11-16）════════════════════════════════════════
   一张画里并四格：同一机位、同一时辰，只换季节。三件事必须做到，否则四联没意义：
   ① 季节要"立刻落位"——用 12-env 的 settleEnv() 把 2.8s 插值直接推到终点，
      否则春那张与夏那张之间风、云、水、柳各走了一段，四格不是"同一刻的四季"；
   ② 相机一帧不动——全程只动季节通道，不碰 camera / controls；
   ③ 拍完把用户原来的季节还原，并且同样立刻落位（不能让他点一下按钮就被丢进 2.8s 过渡）。
   版面用"宣纸留白"：外圈纸色、四格之间留缝、每格左下压一个季节字，
   顶栏题「远 香 堂 · 四 季」，底栏落日期与钤印。 */
const SEASON_QUAD = ['spring', 'summer', 'autumn', 'winter'];
/* 上一次合成的版面（每格在整张画里的像素矩形）。只给门禁量四格用：
   四联要证的事是"四格确实不同"，量之前必须知道每格在哪——不让门去猜版面数字。 */
let _seasonsLayout = null;
function seasonsLayout(){ return _seasonsLayout; }

function seasonsPostcardData(){
  const src = renderer.domElement;
  const sw = src.width, sh = src.height;
  const pad = Math.round(sh * 0.05);          // 纸边
  const head = Math.round(sh * 0.10);         // 顶栏（标题）
  const foot = Math.round(sh * 0.115);        // 底栏（日期 / 钤印）—— 留足印章到纸边的呼吸，否则像被裁
  const gap = Math.round(sh * 0.022);         // 四格之间的纸缝
  const c = document.createElement('canvas');
  c.width = pad * 2 + sw * 2 + gap;
  c.height = pad + head + sh * 2 + gap + foot + pad;
  const g = c.getContext('2d');
  g.fillStyle = '#efe9dc'; g.fillRect(0, 0, c.width, c.height);

  /* 时间/天气先取一次：四格只换季节，其余环境项一律沿用用户当前状态 */
  const stamp = (() => { const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  })();
  const meta = `${stamp} · ${timeLabelNow()} · ${weatherTag()}`;

  /* 还原时连 doy 一起还（2026-12-07）：只还季节会落回代表日 ——「跟随真实节令」/ 看梅机位的日子会丢。
     doy 一给，季节由 applyState 从 doy 反推（与拍之前同一套规则），所以二者一并复原。 */
  const keep = ENV.season, keepDoy = ENV.doy;
  try {
    for (let i = 0; i < 4; i++){
      setEnv('season', SEASON_QUAD[i]);
      settleEnv();                            // 立刻落位，不等过渡
      composer.render();                      // 每格现渲一帧，保证画的是这一季的当下
      g.drawImage(src, pad + (i % 2) * (sw + gap),
                  pad + head + Math.floor(i / 2) * (sh + gap), sw, sh);
    }
  } finally {
    if (ENV.season !== keep || ENV.doy !== keepDoy){
      if (applyState) applyState({ doy: keepDoy }, { via: 'api' }); else setEnv('season', keep);   // 单测注入可不给 applyState
      settleEnv(); composer.render();
    }
  }

  _seasonsLayout = {
    w: c.width, h: c.height,
    rects: SEASON_QUAD.map((s, i) => ({ season: s,
      x: pad + (i % 2) * (sw + gap), y: pad + head + Math.floor(i / 2) * (sh + gap), w: sw, h: sh })),
  };

  const px = c.height / 45;
  /* ── 顶栏：标题 + 右侧小字 ── */
  g.textBaseline = 'alphabetic'; g.textAlign = 'left';
  g.fillStyle = '#2b2b2b';
  g.font = `600 ${px * 1.75}px "Songti SC","SimSun","Noto Serif SC",serif`;
  g.fillText('远 香 堂 · 四 季', pad, pad + head * 0.66);
  g.textAlign = 'right';
  g.font = `${px * 0.78}px "Songti SC","SimSun",serif`;
  g.fillStyle = 'rgba(43,43,43,.62)';
  g.fillText(meta, c.width - pad, pad + head * 0.64);
  g.textAlign = 'left';

  /* ── 四格：细边框 + 左下季节字（白字压暗影，四季底色都压得住）── */
  for (let i = 0; i < 4; i++){
    const x = pad + (i % 2) * (sw + gap);
    const y = pad + head + Math.floor(i / 2) * (sh + gap);
    g.save();
    g.strokeStyle = 'rgba(43,43,43,.24)';
    g.lineWidth = Math.max(1, px * 0.09);
    g.strokeRect(x + 0.5, y + 0.5, sw - 1, sh - 1);
    g.font = `600 ${px * 2.1}px "Songti SC","SimSun","Noto Serif SC",serif`;
    g.shadowColor = 'rgba(0,0,0,.62)'; g.shadowBlur = px * 0.9;
    g.fillStyle = '#f7f4ec';
    g.fillText(ENV_SEASON[SEASON_QUAD[i]].label, x + px * 1.15, y + sh - px * 1.05);
    g.restore();
  }

  /* ── 底栏：一句话说明 + 压角章 ── */
  g.save();
  g.fillStyle = 'rgba(43,43,43,.7)';
  g.font = `${px * 0.8}px "Songti SC","SimSun",serif`;
  g.fillText('春 · 夏 · 秋 · 冬　同一机位连拍，四季并置一纸', pad, c.height - pad * 0.62);
  g.restore();
  drawSeal(g, c.width - pad - px * 1.15, c.height - pad * 0.62 - px * 1.15, px * 2.3);

  return c.toDataURL('image/png');
}

function takeSeasonsPostcard(){
  fb('正在钤印…', 'busy'); markBusy('seasons', true);
  try {
    const url = seasonsPostcardData();
    const d = new Date();
    const a = document.createElement('a');
    a.download = `远香堂-四季四联-${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}.png`;
    a.href = url;
    a.click();
    try { if (typeof onPreview === 'function') onPreview(url, '远香堂 · 四季四联', '同一机位连拍，春夏秋冬并置一纸'); } catch { /* 预览不拦存图 */ }
    fb('已存为四季四联', 'done');
  } catch (e){ console.warn('[四季四联] 生成失败：', e); fb('明信片生成失败', 'error'); }
  finally { markBusy('seasons', false); }
}
  return { seasonsLayout, seasonsPostcardData, takeSeasonsPostcard };
}

function makeLongExposureTools({ ENV, MIST, WIND, advanceWindClock, getWindClock, waterNormalTex, skyMesh, rainbowMesh, getWaterSurface, renderer, composer, decorate, fb, markBusy, timeLabelNow, onPreview }){
/* ══ 长曝光明信片（2026-09-21）══
   普通明信片是"单帧定格"，长曝光则是把**一段流逝的时间**压进一张画：
   星点走成圆弧、萤火拖出断点虚线、雨丝拉成银线、水面磨成玻璃。
   原理是加性帧堆积：每帧先推 windClock（萤火位移、雨水下落、云絮漂移都由它驱动）
   与星野方位角 uStarRot，再渲一帧，以 `lighter` 用 1/N 权重叠进离屏画布。
   权重取 1/N 让曝光**中性**（累计≈单帧平均亮度，不爆白），只是把该动的抹成轨迹。
   ⚠️ 并行前提：堆积循环是同步的，RAF 的 animate 不会插进来 —— 机位在此窗口内冻结，
   所有运动只来自 windClock 的推进，正是长曝光需要的静止机位 + 流动时间。 */
const LXP = {
  frames: 28,       // 采样帧数：太少拖尾断点，太多纯费时（28 帧 ≈ 半秒渲染）
  dt: 0.10,         // 每帧推进的仿真秒 → 总曝光 ≈ 2.8s
  starDeg: 10,      // 星野总转角（度）：>6° 才读得出圆弧；再大就失真成"天文台转场"
};
/* 长曝期间把 windClock 驱动的材质相位统一刷上去（复刻 animate 里对应那几行）。
   ⚠️ animate 不会在同步堆积循环里跑 —— 不刷这些 uniform，材质还停在旧 phase，
   帧间零位移 = 白渲 28 帧。水面 normal 偏移 + 风相位 + 雾相位 + 云相位同源推进。 */
function lxpSyncWind(adv, rainNow){
  advanceWindClock(adv);
  WIND.uTime.value = getWindClock();
  WIND.uRain.value = rainNow;
  if (waterNormalTex){
    waterNormalTex.offset.x += adv * (0.022 + 0.26 * rainNow);  // 比实时略快 = "曝光期"水面拉丝
    waterNormalTex.offset.y += adv * (0.015 + 0.21 * rainNow);
  }
  MIST.uTime.value = getWindClock();
  skyMesh.material.uniforms.uTime.value = getWindClock();
  /* 彩虹独立层的呼吸钟（第七轮从天空球搬出后，uTime 也要单独推） */
  rainbowMesh.material.uniforms.uTime.value = getWindClock();
}
/* 长曝合成本身：返回装裱好的 PNG dataURL。下载与门禁采样共用 ——
   门禁不点 `<a>`（headless 里点不出来），而是直接读这张返回的画。 */
function longExposureData(){
  const N = LXP.frames, adv = LXP.dt;
  const rotStep = LXP.starDeg * Math.PI / 180 / N;
  const skyU = skyMesh.material.uniforms;
  const rainNow = ENV.cur.rainAmount || 0;
  const w = renderer.domElement.width, h = renderer.domElement.height;
  const accum = document.createElement('canvas'); accum.width = w; accum.height = h;
  const ga = accum.getContext('2d');
  ga.globalCompositeOperation = 'lighter';
  const weight = 1 / N;
  try {
    /* 长曝是把"一段时间"压进一张画：每一步都推时间再渲一帧 ⇒ 反射也必须**每步**刷新，
       否则水面反射只更新 1/3 步、长曝出来的倒影会缺轨迹（反射按需更新见 05-water 的注释）。 */
    if (getWaterSurface()) getWaterSurface().userData.reflectEveryFrame = true;
    for (let i = 0; i < N; i++){
      if (skyU.uStarRot) skyU.uStarRot.value = rotStep * i;   // 星野逐帧转一微角 → 圆弧
      lxpSyncWind(adv, rainNow);
      composer.render();
      ga.globalAlpha = weight;
      ga.drawImage(renderer.domElement, 0, 0);
    }
  } finally {
    if (getWaterSurface()) getWaterSurface().userData.reflectEveryFrame = false;
    /* 星野旋转必须归一：否则日常实时渲染里星星会按 uStarRot 一直转下去 */
    if (skyU.uStarRot) skyU.uStarRot.value = 0;
  }
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  c.getContext('2d').drawImage(accum, 0, 0);
  decorate(c, { grain: true });   // 仅长曝叠加暗部胶片颗粒（普通明信片不加）
  return c.toDataURL('image/png');
}
function queueLongExposurePostcard(){
  fb('正在钤印…', 'busy'); markBusy('long', true);
  try {
    const url = longExposureData();
    const a = document.createElement('a');
    a.download = `远香堂长曝-${timeLabelNow()}-${ENV.season}-${ENV.weather}.png`;
    a.href = url;
    a.click();
    try { if (typeof onPreview === 'function') onPreview(url, '长曝光 · 光阴留影', '28 帧加性曝光 — 星轨、流萤与水纹凝于一纸'); } catch { /* 预览不拦存图 */ }
    fb('已存为长曝明信片', 'done');
  } catch (e){ console.warn('[长曝] 生成失败：', e); fb('明信片生成失败', 'error'); }
  finally { markBusy('long', false); }
}
  return { longExposureData, queueLongExposurePostcard, lxpConfig: () => ({ ...LXP }) };
}

function makePostcardSaveTools({ ENV, timeLabelNow, fb, markBusy, pickSavePath, postcardData, onPreview }){
/* 能力探测：只问"这个浏览器能不能做到"，不猜 UA */
function saveCaps(){
  const caps = { canShareFiles: false, canShare: false, canClipboardImg: false };
  try { caps.canShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function'; } catch { /* 无 navigator */ }
  try {
    caps.canClipboardImg = !!(navigator.clipboard && typeof navigator.clipboard.write === 'function'
                              && typeof ClipboardItem !== 'undefined');
  } catch { /* 非安全上下文里 clipboard 可能是 undefined */ }
  return caps;
}
/* canShareFiles 必须**带一个真实的文件**去问 —— 桌面 Chrome 的 share 存在，但对 files 返回 false */
function dataUrlToBlob(url){
  const [head, b64] = String(url).split(',');
  const mime = (head.match(/data:([^;]+)/) || [])[1] || 'image/png';
  const bin = atob(b64);
  const buf = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) buf[i] = bin.charCodeAt(i);
  return new Blob([buf], { type: mime });
}
function postcardFilename(){
  return `远香堂-${timeLabelNow()}-${ENV.season}-${ENV.weather}.png`;
}
/* 返回 'share' | 'clipboard' | 'download'（异步路已启动），失败一律落回下载 */
function savePostcard(dataUrl){
  const forceDownload = (() => { try { return /[?&]download=1(?:&|#|$)/.test(location.search); } catch { return false; } })();
  const caps = saveCaps();
  const blob = (() => { try { return dataUrlToBlob(dataUrl); } catch { return null; } })();
  let file = null;
  try { file = blob ? new File([blob], postcardFilename(), { type: 'image/png' }) : null; } catch { file = null; }
  if (file && !forceDownload && caps.canShare){
    try { if (navigator.canShare({ files: [file] })) caps.canShareFiles = true; } catch { /* 不支持就是 false */ }
  }
  const path = forceDownload ? 'download' : pickSavePath(caps);

  if (path === 'share' && file){
    navigator.share({ files: [file], title: '远香堂', text: '拙政园 · 远香堂对景' })
      .then(() => fb('已分享', 'done'))
      /* 用户取消（AbortError）不该算失败，也不该再下载一遍 —— 他刚刚明确拒绝了 */
      .catch((e) => {
        if (e && e.name === 'AbortError'){ fb('已取消', 'info'); return; }
        download(dataUrl);
      });
    return;
  }
  if (path === 'clipboard' && blob){
    navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })])
      .then(() => fb('明信片已复制，去粘贴吧', 'done'))
      .catch(() => download(dataUrl));
    return;
  }
  download(dataUrl);
}
/* 老路径：<a download>。桌面可靠，移动端视浏览器而定（所以只做兜底） */
function download(dataUrl, name, doneText = '已存为明信片'){
  try {
    const a = document.createElement('a');
    a.download = name || postcardFilename();
    a.href = dataUrl;
    a.click();
    fb(doneText, 'done');
  } catch (e){ console.warn('[明信片] 下载失败：', e); fb('明信片生成失败', 'error'); }
}

function takePostcard(){
  fb('正在钤印…', 'busy'); markBusy('shot', true);
  try { savePostcard(postcardData()); }
  catch (e){ console.warn('[明信片] 生成失败：', e); fb('明信片生成失败', 'error'); }
  finally { markBusy('shot', false); }
}
/* 分享「这张画」：与存图同一条分流，只是文案不同（它就是"存到相册/发出去"的动作本身） */
function sharePostcardImage(){
  fb('正在钤印…', 'busy'); markBusy('shot', true);
  try { savePostcard(postcardData()); }
  catch (e){ console.warn('[明信片] 分享失败：', e); fb('分享失败', 'error'); }
  finally { markBusy('shot', false); }
}
  return { takePostcard, sharePostcardImage };
}

function decoratePostcard(c, { grain = false } = {}, deps){
    const g2 = c.getContext('2d');
    const px = c.height / 45, pad = px * 1.4;
    if (grain){
      /* 暗部胶片颗粒（仅长曝）：长曝把随机噪声平均掉了，画面越静越"塑料"。
         给低分辨率单色噪声叠 soft-light —— soft-light 在暗部放大的振幅正好落在
         胶片颗粒该出现的地方（高光若也铺一层就糊了亮部细节）。低分辨率 + 拉伸 =
         颗粒偏粗，贴近真实胶片上的银盐颗粒而非屏幕噪点。 */
      const gw = Math.max(64, c.width >> 3), gh = Math.max(64, c.height >> 3);
      const n = document.createElement('canvas'); n.width = gw; n.height = gh;
      const ng = n.getContext('2d');
      const id = ng.createImageData(gw, gh);
      for (let i = 0; i < id.data.length; i += 4){
        const v = Math.random() * 255;
        id.data[i] = id.data[i + 1] = id.data[i + 2] = v; id.data[i + 3] = 255;
      }
      ng.putImageData(id, 0, 0);
      g2.save();
      g2.globalCompositeOperation = 'soft-light';
      g2.globalAlpha = 0.30;
      g2.drawImage(n, 0, 0, gw, gh, 0, 0, c.width, c.height);
      g2.restore();
    }
    g2.shadowColor = 'rgba(0,0,0,.55)'; g2.shadowBlur = px * 0.6;
    g2.fillStyle = '#f5f2ea';
    g2.font = `600 ${px * 1.6}px "Songti SC","SimSun","Noto Serif SC",serif`;
    g2.fillText('远 香 堂', pad, c.height - pad - px * 1.1);
    g2.font = `${px * 0.72}px "Songti SC","SimSun",serif`;
    g2.fillStyle = 'rgba(245,242,234,.92)';
    g2.fillText(`拙政园 · ${deps.timeLabelNow()}${deps.ENV_SEASON[deps.ENV.season].label} · ${deps.weatherTag()}`, pad, c.height - pad);
    const d = new Date();
    g2.textAlign = 'right';
    g2.fillText(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`,
                 c.width - pad, c.height - pad);
    g2.textAlign = 'left';
    if (VIEWER_ON){
      /* M1：节气 · 候名落在「远香堂」之上一行（不改原有两行文字，门禁/样张口径不变） */
      const tl = termLine();
      if (tl) g2.fillText(tl, pad, c.height - pad - px * 3.3);
      /* M4：左上角「今日所遇」≤3 条；起点在装裱框内（避开 season 门的 2,2 角点） */
      const ev = todayEvents();
      if (ev.length){
        g2.font = `${px * 0.6}px "Songti SC","SimSun",serif`;
        let y = pad * 2.2;
        g2.fillText('今日所遇', pad * 1.6, y);
        for (const e of ev){ y += px * 0.85; g2.fillText('· ' + e, pad * 1.6, y); }
        /* polish16：「今日所遇」满 3 事 ⇒ 在列表末尾钤一枚「今日」小印。
           ⚠️ **必须放左侧且要小**：postcard-guard 断言「朱砂重心 x > 画宽 60%」，
              那是给右侧题款之下的主印立的。小印边长取 px*0.9（主印约 px*2.4），
              红像素量远小于主印，重心基本不动。
              `?stamp=0` 关掉；`?viewer=0` 由外层整段不装。 */
        const stampOff = (() => { try { return /[?&]stamp=0(?:&|#|$)/.test(location.search); } catch { return false; } })();
        if (shouldStampToday(ev, { off: stampOff })){
          const sz = px * 0.9, sx = pad * 1.6 + px * 0.15, sy2 = y + px * 0.55;
          g2.save();
          g2.shadowBlur = 0;
          /* 朱文小印：红底白字（与主印「白文/朱文」的默认风格区分开，一眼看出是标记而非署名） */
          g2.fillStyle = 'rgba(178,58,46,.92)';
          g2.fillRect(sx, sy2, sz, sz);
          g2.fillStyle = '#fdf8ef';
          g2.font = `${px * 0.5}px "Songti SC","SimSun",serif`;
          g2.textAlign = 'center'; g2.textBaseline = 'middle';
          g2.fillText('今', sx + sz / 2, sy2 + sz * 0.27);
          g2.fillText('日', sx + sz / 2, sy2 + sz * 0.73);
          g2.restore();
          g2.textAlign = 'left'; g2.textBaseline = 'alphabetic';
          g2.shadowBlur = px * 0.6;
        }
      }
    }

    /* ── 装裱：内缩一圈留白细框，宣纸镶边的观感（画框先画，别盖住字）── */
    g2.shadowBlur = 0;
    g2.strokeStyle = 'rgba(245,242,234,.5)';
    g2.lineWidth = Math.max(1, px * 0.1);
    g2.strokeRect(pad * 0.85, pad * 0.85, c.width - pad * 1.7, c.height - pad * 1.7);

    /* ── 右侧竖排题款：书画款式，自上而下、自右向左 ── */
    g2.shadowColor = 'rgba(0,0,0,.55)'; g2.shadowBlur = px * 0.6;
    g2.textAlign = 'center'; g2.textBaseline = 'middle';
    const tx = c.width - pad * 2.4;
    g2.fillStyle = '#f5f2ea';
    g2.font = `600 ${px * 1.12}px "Songti SC","SimSun","Noto Serif SC",serif`;
    let ty = pad * 2.6;
    for (const ch of '拙政园远香堂'){ g2.fillText(ch, tx, ty); ty += px * 1.32; }
    /* 题款左侧再落一列小字：季节 · 时辰 · 天气 */
    g2.font = `${px * 0.6}px "Songti SC","SimSun",serif`;
    g2.fillStyle = 'rgba(245,242,234,.9)';
    let sy = pad * 2.9;
    for (const ch of `${deps.ENV_SEASON[deps.ENV.season].label}·${deps.timeLabelNow()}·${deps.weatherTag()}`){
      g2.fillText(ch, tx - px * 1.6, sy); sy += px * 0.76;
    }
    /* 钤印于题款之下（压角章）—— 印章是"作品感"的落点 */
    g2.shadowBlur = px * 0.4;
    deps.drawSeal(g2, tx - px * 0.85, ty + px * 0.9, px * 1.7);

    g2.textAlign = 'left'; g2.textBaseline = 'alphabetic';
    return g2;
}

export function createPostcards({ ENV, ENV_SEASON, MIST, WIND, advanceWindClock, getWindClock, composer, renderer, skyMesh, rainbowMesh, waterNormalTex, getWaterSurface, setEnv, settleEnv, timeLabelNow, weatherTag, applyState, getSeal, feedback, onPreview = null }){
  /* 反馈出口（polish11 · T3.3）：本模块零 import 是硬约束（probe/postcard-module-unit.mjs ①），
     所以 HOOKS.feedback 由 11-loop 注入，而不是在这里 import。没注入（单测替身）⇒ 静默。 */
  const fb = (msg, kind) => { try { if (typeof feedback === 'function') feedback(msg, kind); } catch {} };
  /* 计算期间按钮忙碌态。按 data-act 找按钮：不新造 DOM，只动 aria-busy 与 .busy 类（样式在 11c-ux 注入）。 */
  const markBusy = (act, on) => {
    try {
      const b = document.querySelector('#env [data-act="' + act + '"]');
      if (!b) return;
      if (on){ b.setAttribute('aria-busy', 'true'); b.classList.add('busy'); }
      else { b.removeAttribute('aria-busy'); b.classList.remove('busy'); }
    } catch { /* 单测替身无 DOM：静默 */ }
  };
  /* 闲章：白文（朱砂底 + 阴刻白字，默认，即改版前的样子）/ 朱文（白底 + 红字 + 红边），斑驳做旧。
     印章是明信片"作品感"的关键一笔 —— 没有它，一张截图就只是截图；
     钤上印才像一幅被收藏过的画。
     印文 / 样式由 getSeal() 在**钤印那一刻**取（URL ?seal= > localStorage > 「云根」，见 00c-ux §14），
     本模块仍零 import：取值函数由 11-loop 注入；没注入（单测替身）就回落「云根」白文。 */
  const sealNow = () => {
    let s = null;
    try { s = typeof getSeal === 'function' ? getSeal() : null; } catch { s = null; }
    return { text: (s && s.text) || '云根', style: s && s.style === 'zhu' ? 'zhu' : 'bai' };
  };
  function drawSeal(g, cx, cy, size, { text, style } = sealNow()){
    const cells = sealLayout(text);
    g.save();
    g.translate(cx, cy);
    g.rotate(-0.04);                                  // 手钤不可能绝对水平
    const r = size / 2;
    const zhu = style === 'zhu';
    if (zhu){
      g.fillStyle = 'rgba(247,242,231,.94)';           // 朱文：印面空处是纸色（压在画上要读得出，故不透明）
      g.fillRect(-r, -r, size, size);
      g.shadowColor = 'transparent';                   // 投影只给印面外轮廓；红字红边再带黑影就糊
      g.strokeStyle = '#B23A2E';                       // 朱文粗边
      g.lineWidth = size * 0.09;
      g.strokeRect(-r * 0.88, -r * 0.88, size * 0.88, size * 0.88);
    } else {
      g.fillStyle = '#B23A2E';
      g.fillRect(-r, -r, size, size);
      g.fillStyle = 'rgba(245,242,234,.28)';            // 斑驳：印泥不匀
      for (let i = 0; i < 90; i++){
        g.fillRect(-r + Math.random() * size, -r + Math.random() * size, size * 0.05, size * 0.05);
      }
      g.strokeStyle = 'rgba(245,242,234,.72)';          // 印面留边
      g.lineWidth = size * 0.055;
      g.strokeRect(-r * 0.74, -r * 0.74, size * 0.74, size * 0.74);
    }
    g.fillStyle = zhu ? '#B23A2E' : '#f5f2ea';
    g.textAlign = 'center'; g.textBaseline = 'middle';
    /* 朱文粗边占到印面 ±0.40 以内，字整体收 0.88 留一线空，免得红字与红边粘成一团；白文 k=1 保持原像素 */
    const k = zhu ? 0.88 : 1;
    for (const c of cells){
      g.save();
      g.translate(c.x * k * size, c.y * k * size);
      if (c.sy !== 1) g.scale(1, c.sy);
      g.font = `600 ${size * c.fs * k}px "Songti SC","SimSun","Noto Serif SC",serif`;
      g.fillText(c.ch, 0, 0);
      g.restore();
    }
    if (zhu){                                          // 朱文的斑驳：纸色细点压在红字红边上（印泥没吃透）
      g.fillStyle = 'rgba(247,242,231,.55)';
      for (let i = 0; i < 90; i++){
        g.fillRect(-r + Math.random() * size, -r + Math.random() * size, size * 0.035, size * 0.035);
      }
    }
    g.restore();
  }
  /* 画面落到画布后，统一做题跋 / 装裱 / 题款 / 钤印。普通与长曝光两种明信片共用，
     保证两张画的"作品感"完全一致（长曝只是多了拖尾合成的画面素材）。 */
  const decorate = (c, opts = {}) => decoratePostcard(c, opts, { ENV_SEASON, ENV, timeLabelNow, weatherTag, drawSeal });

  function postcardData(){
    composer.render();                    // 亲自渲一帧：没有 preserveDrawingBuffer，缓冲必须现渲现取
    const src = renderer.domElement;
    const c = document.createElement('canvas');
    c.width = src.width; c.height = src.height;
    c.getContext('2d').drawImage(src, 0, 0);
    decorate(c);
    return c.toDataURL('image/png');
  }
  /* ⚠️ 同步完成语义不许改（polish11 · T3.3）：probe 在同一次 evaluate 里等同步结果。
     所以忙碌态只是"先把 toast 文本写进 DOM 再同步干"，长曝那 ~0.5s 里浏览器画不到它；
     确定能看到的是**完成回执**（本帧末尾合成时已在 DOM 上）。不要对外宣称"有进度条"。

     ── polish16：手机存不了图 ──
     旧实现只有 `<a download>` + `a.click()`。iOS Safari 不支持 download 属性，点了**毫无反应**；
     微信内置浏览器同理。这类静默失败最难受：toast 说"已存为明信片"，相册里却没有。
     现在按 pickSavePath 分流：能 share 文件就 share（用户可以直接"存到相册 / 发微信"），
     其次复制到剪贴板，最后才是下载。`?download=1` 强制走老路径（门禁与排查用）。 */
  const { takePostcard, sharePostcardImage } = makePostcardSaveTools({ ENV, timeLabelNow, fb, markBusy, pickSavePath, postcardData, onPreview });
  const { longExposureData, queueLongExposurePostcard, lxpConfig } = makeLongExposureTools({ ENV, MIST, WIND, advanceWindClock, getWindClock, waterNormalTex, skyMesh, rainbowMesh, getWaterSurface, renderer, composer, decorate, fb, markBusy, timeLabelNow, onPreview });

  const { seasonsLayout, seasonsPostcardData, takeSeasonsPostcard } = makeSeasonPostcardTools({ ENV, ENV_SEASON, renderer, composer, setEnv, settleEnv, applyState, timeLabelNow, weatherTag, drawSeal, fb, markBusy, onPreview });

  return {
    postcardData, takePostcard, sharePostcardImage, longExposureData, queueLongExposurePostcard,
    seasonsLayout, seasonsPostcardData, takeSeasonsPostcard, lxpConfig,
  };
}
