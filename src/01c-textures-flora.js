// 01c-textures-flora: 花木 / 器物 / 宫灯贴图（2026-12-18 硬化批六，从 01b-textures.js 尾部整簇原样搬出）
//   搬出内容：柳叶帘幕、桃瓣 / 荷瓣 / 梅瓣、梅树皮（各自带懒缓存 _*Tex）、青花瓷、宫灯绢面、灯下纸面自发光遮罩。
//   为什么单独成文件：花木与陈设贴图只吃 THREE + mulberry32 + TAU（局部固定种子/纯算术，不碰全局随机流 rnd()/rr()），
//   与 01b 前半的地面/瓦/匾额/水面贴图互不依赖；01b 超过 800 行软限，整簇搬出后可退出债务台账。
//   原文逐字节未改；01b-textures.js 末尾保留门面（import 后 export 同一批绑定），01-materials 等调用方零改动。
import { THREE } from '../vendor.js';
import { mulberry32, TAU } from './00-config.js';

/* 柳叶帘幕贴图（2026-09-15 柳树重塑）：竖条带 —— 一根微弯细茎 + 沿茎密生的
   窄小柳叶（左右互生、沿茎下指）。canvas 顶部 = 贴图 v=1 = 飘带挂点端 → 偏深；
   梢端偏亮。instanceColor 再叠加内外层次。alphaTest 硬裁边：无透明排序问题。 */
export function makeWillowCurtainTex(){
  const W = 128, H = 560;
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const c = cv.getContext('2d');
  c.clearRect(0, 0, W, H);
  const rnd2 = mulberry32(20260916);        // 固定种子：贴图每次一致
  // 茎：中央微弯竖线（v=1 顶在 canvas 顶部）
  c.strokeStyle = 'rgba(122,124,82,0.95)'; c.lineWidth = 3;
  c.beginPath();
  let sx = W / 2;
  c.moveTo(sx, 4);
  for (let y = 4; y <= H - 4; y += 14){
    sx = W / 2 + Math.sin(y * 0.022) * 5;
    c.lineTo(sx, y);
  }
  c.stroke();
  /* 叶：左右互生、窄披针形。叶距带抖动（步长 8~16px 随机），越往梢端越稀
     （真实柳穗上密下疏）；色相顶深梢亮、逐叶 ±8% 明度与色相噪声 ——
     首版被验收判"等距串珠+整树一个色"，这两处是主因。 */
  let y = 10;
  let row = 0;
  while (y < H - 6){
    const tt = y / H;                              // 0=挂点端 → 1=梢端
    const g = 1 - tt;
    const lr = row % 2 === 0 ? 1 : -1;
    row++;
    y += 8 + rnd2() * 8 + tt * 6;                   // 步长随梢端渐大 = 密度渐疏
    if (rnd2() < tt * 0.30) continue;              // 梢端随机跳叶
    const L = (13 + rnd2() * 13) * (1.05 - tt * 0.22);
    const Wd = 3.4 + rnd2() * 1.8;
    const cx = W / 2 + Math.sin(y * 0.022) * 5 + lr * 3;
    const li = 0.90 + rnd2() * 0.18;
    /* 第十二轮：整贴图提亮+绿移 —— 旧顶部 (158,128,116) 枯褐调挂上枝后整帘读作
       "墨绿近黑"（三轮验收同一结论）。现顶部 (158,182,116) 中性黄绿、
       梢端 (128,212,116) 亮黄绿，配合材质底色 ×1.3 春芽提亮 */
    const rC = Math.round((128 + 30 * g) * li);
    const gC = Math.round((170 - 12 * g) * li);
    const bC = Math.round((92 + 24 * g) * li);
    c.save();
    c.translate(cx, y);
    c.rotate(lr * (0.95 + (rnd2() - 0.5) * 0.5));
    c.fillStyle = `rgb(${rC},${gC},${bC})`;
    c.beginPath();
    c.ellipse(lr * L * 0.45, 0, L * 0.62, Wd * 0.5, 0, 0, TAU);
    c.fill();
    c.restore();
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/* 桃花瓣窗(canvas)：一朵五瓣桃花的单瓣贴图 —— 泪滴形花瓣、粉白渐变、透明底。
   花(blossom)由 5 片中空花瓣卡以 instancing 拼成，落花(petal)直接用单片。
   用同一张贴图保证桃花/落花同色系（"桃红柳绿"里桃得是粉色，不是大红）。 */
let _peachPetalTex = null;
export function makePeachPetalTex(){
  if (_peachPetalTex) return _peachPetalTex;
  const S = 64;
  const cv = document.createElement('canvas'); cv.width = cv.height = S;
  const c = cv.getContext('2d');
  c.clearRect(0, 0, S, S);
  const cx = S / 2;
  const drawPetal = (scale, col, yOff = 0) => {   // 泪滴：尖在上、圆腹在下
    const tip = 8 * scale, base = (S - 8) * scale, W = 21 * scale;
    c.beginPath();
    c.moveTo(cx, tip);
    c.quadraticCurveTo(cx + W, (tip + base) * 0.5, cx, base + yOff);
    c.quadraticCurveTo(cx - W, (tip + base) * 0.5, cx, tip);
    c.closePath();
    c.fillStyle = col; c.fill();
  };
  drawPetal(1, 'rgba(250,205,216,1)');            // 底：浅粉
  drawPetal(0.82, 'rgba(238,150,178,0.9)', 2);    // 内：中粉偏红（瓣根到中部）
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  _peachPetalTex = tex;
  return tex;
}

/* 荷瓣贴图（2026-10-14 · 用户近看反馈"花朵是明显的几何图片叠加"）：
   旧 MAT.lotus 是纯色 F2C7D4，20 瓣同色塑料片。本贴图给瓣面三件事：
   ① 纵向渐变：瓣根近白 → 瓣尖粉（真实荷花瓣尖色深）；
   ② 中脉 + 4 条侧脉的细线（放射状，读出"瓣是有结构的"）；
   ③ 边缘一线更深的粉（瓣缘翻光）。
   坐标约定与 makeLotusPetalGeo 的 uv 对齐：v=0 瓣根、v=1 瓣尖、u -1..1 宽向。
   无 alpha（几何本身就是瓣形，不需要假瓣），sRGB。 */
let _lotusPetalTex = null;
export function makeLotusPetalTex(){
  if (_lotusPetalTex) return _lotusPetalTex;
  const W = 128, H = 256;
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const c = cv.getContext('2d');
  /* ① 纵向渐变：根白尖粉（linearGradient 沿 v） */
  const g = c.createLinearGradient(0, H, 0, 0);         // y=H 瓣根 → y=0 瓣尖
  g.addColorStop(0.00, '#FDF3F6');                      // 瓣根近白
  g.addColorStop(0.35, '#F6D3DE');                      // 下半浅粉
  g.addColorStop(0.80, '#EEAEC2');                      // 上半粉
  g.addColorStop(1.00, '#E89BB5');                      // 瓣尖深粉
  c.fillStyle = g; c.fillRect(0, 0, W, H);
  /* ② 脉络：中脉 1 条 + 侧脉 4 条，从瓣根向瓣尖放射、细、半透明深粉 */
  c.strokeStyle = 'rgba(214,120,150,0.55)';
  c.lineWidth = 1.6;
  const vein = (x0, x1) => {
    c.beginPath();
    c.moveTo(x0, H);
    c.quadraticCurveTo((x0 + x1) / 2 + (x1 - x0) * 0.18, H * 0.5, x1, 6);
    c.stroke();
  };
  vein(W/2, W/2);                                        // 中脉（直）
  for (let k = 1; k <= 4; k++){
    const spread = (W * 0.44) * (k / 4);
    vein(W/2, W/2 + (k % 2 ? 1 : -1) * spread);          // 左右各两条
  }
  /* ③ 瓣缘一线更深（顶端 8% 一道浅缘线，模拟瓣缘翻光） */
  c.strokeStyle = 'rgba(199,90,130,0.5)';
  c.lineWidth = 2.2;
  c.beginPath(); c.moveTo(W*0.30, 4); c.quadraticCurveTo(W/2, -2, W*0.70, 4); c.stroke();
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  _lotusPetalTex = tex;
  return tex;
}

/* ⚠️⚠️ 梅的瓣贴图（2026-10-06 二轮 · 老黄："梅花颜色也不对"）：**必须是白/灰底**。
   真因不在材质底色，而在**这张贴图是粉的**（上面桃瓣：底 250,205,216 + 内 238,150,178）——
   粉贴图 × 黄色实例色 = **橙锈色**，所以腊梅怎么调都读作锈红、红梅也发闷。
   （我第一版只把材质底色改白，没用：色污染在贴图里。）
   形状与桃瓣**逐字同参**（同一朵花的轮廓，只是不着色），灰度只表达瓣根到瓣心的明度层次，
   色相完全交给实例色（blossomA→blossomB）。 */
let _plumPetalTex = null;
export function makePlumPetalTex(){
  if (_plumPetalTex) return _plumPetalTex;
  const S = 64;
  const cv = document.createElement('canvas'); cv.width = cv.height = S;
  const c = cv.getContext('2d');
  c.clearRect(0, 0, S, S);
  const cx = S / 2;
  /* 花瓣形状（2026-10-07 改）：**外缘宽而圆、基部收窄** —— 真实梅瓣就长这样。
     旧版画的是两头尖的柳叶形（上下都是尖点、最宽在正中），近看五片尖瓣呈放射条状；
     多模态对贴脸图的判读是"花瓣细长、带尖、呈放射条状…像花瓣＋叶片混贴的剪影，不像梅花"。
     ⚠️ 方向别搞反：canvas 的 y **小端（上）= 花瓣外缘**、y 大端（下）= 花心侧
        —— three 的 flipY 默认为真（贴图上下与 plane 一致），而 plane 的底边被
        translate 到了花心（见 06-vegetation 的 makePlumFlowerGeo）。 */
  const drawPetal = (scale, col, yOff = 0) => {
    const yOut = 5 * scale, yIn = (S - 6) * scale;   // 外缘端 / 基部端
    const wIn = 11 * scale, wOut = 22 * scale;       // 基部半宽 / 最宽处半宽
    const dy = yIn - yOut;
    c.beginPath();
    c.moveTo(cx - wIn, yIn + yOff);
    /* 左缘：基部外扩 → 最宽处落在偏外（约 0.4 处）→ 收成圆弧外缘（控制点贴近 yOut 保证不是尖角） */
    c.bezierCurveTo(cx - wOut * 0.98, yIn - dy * 0.55, cx - wOut, yOut + dy * 0.10, cx, yOut + yOff);
    c.bezierCurveTo(cx + wOut, yOut + dy * 0.10, cx + wOut * 0.98, yIn - dy * 0.55, cx + wIn, yIn + yOff);
    c.closePath();
    c.fillStyle = col; c.fill();
  };
  drawPetal(1, 'rgba(246,246,246,1)');            // 底：近白
  drawPetal(0.82, 'rgba(214,214,214,0.9)', 2);    // 内：浅灰（只做明度层次，不带色相）
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  _plumPetalTex = tex;
  return tex;
}

/* ══ 梅树皮 bump 贴图（2026-10-09 · 老黄："主干和主枝条太过光滑像不锈钢一样光滑还带着
      光泽感，没有树干该有的纹理和树疤（结）"）════════════════════════════════════
   参考图（老黄给的蜡梅/梅实拍）：深褐近黑、带冷灰调；**细枝相对光滑但有细纵向皮纹**，
   分枝节点颜色更深、花簇着生处略膨大有环状芽鳞痕（= 树疤/结）。
   ⇒ 生成一张**竖向沟纹 + 椭圆树疤**的灰度 bump（亮=凸、暗=凹）：
     · 纵纹：竖向窄条带（宽度不均、略带倾斜），模拟纵向皮裂；
     · 树疤：随机散布的小椭圆深色环（外亮内暗），模拟节疤/芽鳞痕；
     · 噪声底：低频明暗让整体不发闷。
   ⚠️ 纹理 wrap 设 RepeatWrapping + repeat 高值（主干细长，UV 是 TubeGeometry 的
      u=环向/v=轴向，v 0→1 走整条干——repeat.y 高一些让纹路密）。 */
let _plumBarkTex = null;
export function makePlumBarkTex(){
  if (_plumBarkTex) return _plumBarkTex;
  const S = 128;
  const cv = document.createElement('canvas'); cv.width = S; cv.height = S;
  const c = cv.getContext('2d');
  /* 底改**近白**（2026-10-09 二轮）：这张贴图同时做 map 与 bumpMap——
     map 走"材质色 × 贴图"，底色偏灰会把干/枝整体压暗一档；近白底让 color(0x4A423C)
     主导色相、贴图只出明暗变化。 */
  c.fillStyle = '#f2f2f2'; c.fillRect(0, 0, S, S);
  // 低频噪声底
  for (let i = 0; i < 300; i++){
    const x = Math.random() * S, y = Math.random() * S, r = 2 + Math.random() * 6;
    c.fillStyle = `rgba(${Math.random() > 0.5 ? 255 : 120},${Math.random() > 0.5 ? 255 : 120},${Math.random() > 0.5 ? 255 : 120},0.07)`;
    c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.fill();
  }
  // 纵向皮纹：竖向窄条带（宽度不均、略倾斜），模拟纵向皮裂 —— 2026-10-09 三轮调浅：
  // 旧 rgba(40,40,40) 近黑 ⇒ 整体读成"深黑褐"而非老黄要的"常见树干灰褐" ⇒ 提到 96 档灰。
  for (let i = 0; i < 30; i++){
    const x0 = Math.random() * S;
    const w = 1.5 + Math.random() * 4;
    const tilt = (Math.random() - 0.5) * 14;
    const shade = Math.random() > 0.45;
    c.strokeStyle = shade ? 'rgba(96,92,86,0.70)' : 'rgba(255,255,255,0.55)';
    c.lineWidth = w;
    c.beginPath();
    c.moveTo(x0, -4);
    c.quadraticCurveTo(x0 + tilt * 0.5, S * 0.5, x0 + tilt, S + 4);
    c.stroke();
  }
  // 树疤/芽鳞痕：随机散布的小椭圆环（外亮环+内暗心）—— 同样调浅（35→84 档）
  for (let i = 0; i < 9; i++){
    const x = 10 + Math.random() * (S - 20), y = 10 + Math.random() * (S - 20);
    const rx = 4 + Math.random() * 6, ry = rx * (0.65 + Math.random() * 0.3);
    c.fillStyle = 'rgba(84,80,74,0.80)';
    c.beginPath(); c.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2); c.fill();
    c.strokeStyle = 'rgba(255,255,255,0.7)';
    c.lineWidth = 2;
    c.beginPath(); c.ellipse(x, y, rx + 2, ry + 2, 0, 0, Math.PI * 2); c.stroke();
  }
  /* 不规则裂纹（2026-10-09 二轮 · 老黄："布有不规则的裂纹和树疤"）：
     6 条**折线**裂纹（每段随机转向、35% 概率分叉），模拟老树皮的龟裂 —— 折线比竖条更像
     裂纹、方向杂乱（不只竖向）⇒ 近看是"开裂的糙树皮"而不是"竖条纹路"。 */
  for (let i = 0; i < 6; i++){
    let x = Math.random() * S, y = Math.random() * S;
    let ang = Math.random() * Math.PI * 2;
    c.strokeStyle = 'rgba(74,70,66,' + (0.50 + Math.random() * 0.25).toFixed(2) + ')';   // 2026-10-09 三轮：25→74 档（别读成近黑）
    c.lineWidth = 1.5 + Math.random() * 2;
    c.beginPath(); c.moveTo(x, y);
    const segs = 4 + ((Math.random() * 4) | 0);
    for (let k = 0; k < segs; k++){
      ang += (Math.random() - 0.5) * 1.6;
      x += Math.cos(ang) * (5 + Math.random() * 9);
      y += Math.sin(ang) * (5 + Math.random() * 9);
      c.lineTo(x, y);
      if (Math.random() < 0.35){
        c.moveTo(x, y);
        let bx = x, by = y, ba = ang + (Math.random() - 0.5) * 1.2;
        for (let m = 0; m < 3; m++){
          ba += (Math.random() - 0.5) * 1.2;
          bx += Math.cos(ba) * (4 + Math.random() * 6);
          by += Math.sin(ba) * (4 + Math.random() * 6);
          c.lineTo(bx, by);
        }
        c.moveTo(x, y);
      }
    }
    c.stroke();
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.wrapS = THREE.RepeatWrapping; tex.wrapT = THREE.RepeatWrapping;
  /* repeat：主干 UV 是 u=环向/v=轴向、各段 0→1 —— repeat(2,3) 让 3m 干上竖纹密到
     "细纵向皮纹"的密度（repeat 1 的话整条干只有一圈纹，拉成宽条 = 假）。 */
  tex.repeat.set(2, 3);
  tex.colorSpace = THREE.NoColorSpace;          // bump 走线性；map 也只出明度（色相交给 color）
  _plumBarkTex = tex;
  return tex;
}


/* ══ polish8b 厅堂陈设贴图（2026-12-04）══════════════════════════════════════
   两张都用**局部随机流**（mulberry32 固定种子）：全局 rnd() 是全园共用的一条流，
   多吃一个数就会让后面所有树石位置漂移（layout-fingerprint 会红）。 */

/* 青花：白釉地 + 钴蓝缠枝莲（颈部回纹带、肩部如意云头、腹部缠枝、近足莲瓣）。
   贴在 LatheGeometry 的 UV 上：u 绕一圈、v 自下而上。钴料"晕散"用同色低透明多描一遍。 */
export function makeBlueWhiteTex(){
  const W = 512, H = 512;
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d');
  const lr = mulberry32(0xB1E5), lrr = (a, b) => a + lr() * (b - a);
  g.fillStyle = '#F4F2EA'; g.fillRect(0, 0, W, H);
  const COB = 'rgba(28,52,128,', band = (y, h) => { g.fillStyle = COB + '0.85)'; g.fillRect(0, y, W, h); };
  /* canvas y 向下 ⇒ v 自下而上：顶部 = 瓶口 */
  band(18, 3); band(56, 2);                                  // 颈部回纹带上下线
  g.strokeStyle = COB + '0.8)'; g.lineWidth = 2;
  for (let x = 0; x < W; x += 16){                           // 回纹
    g.beginPath(); g.moveTo(x, 50); g.lineTo(x, 26); g.lineTo(x + 12, 26); g.lineTo(x + 12, 44); g.lineTo(x + 5, 44); g.lineTo(x + 5, 34); g.stroke();
  }
  for (let x = 0; x < W; x += 64){                           // 肩部如意云头
    g.fillStyle = COB + '0.75)';
    g.beginPath(); g.moveTo(x, 64); g.quadraticCurveTo(x + 32, 128, x + 64, 64); g.quadraticCurveTo(x + 32, 92, x, 64); g.fill();
  }
  band(150, 2);
  /* 腹部缠枝莲：一条起伏主藤 + 每个波谷一朵莲 + 卷须叶 */
  for (const pass of [[6, 0.18], [2.2, 0.85]]){
    g.strokeStyle = COB + pass[1] + ')'; g.lineWidth = pass[0];
    g.beginPath();
    for (let x = 0; x <= W; x += 4){ const y = 290 + Math.sin(x / W * Math.PI * 8) * 46; x ? g.lineTo(x, y) : g.moveTo(x, y); }
    g.stroke();
  }
  for (let k = 0; k < 8; k++){
    const x = (k + 0.25) / 8 * W, y = 290 + Math.sin((k + 0.25) / 8 * Math.PI * 8) * 46;
    g.fillStyle = COB + '0.2)'; g.beginPath(); g.arc(x, y, 30, 0, TAU); g.fill();   // 晕散
    g.fillStyle = COB + '0.8)';
    for (let p = 0; p < 7; p++){                              // 莲瓣
      const a = -Math.PI / 2 + (p - 3) * 0.42;
      g.beginPath(); g.ellipse(x + Math.cos(a) * 13, y + Math.sin(a) * 13, 12, 5, a, 0, TAU); g.fill();
    }
    g.fillStyle = '#F4F2EA'; g.beginPath(); g.arc(x, y + 2, 5, 0, TAU); g.fill();
    for (let l = 0; l < 3; l++){                              // 卷须叶
      const lx = x + lrr(-40, 40), ly = y + lrr(-50, 50);
      g.fillStyle = COB + '0.65)'; g.beginPath(); g.ellipse(lx, ly, lrr(8, 13), lrr(3, 5), lr() * Math.PI, 0, TAU); g.fill();
    }
  }
  band(420, 2);
  for (let x = 0; x < W; x += 32){                            // 近足莲瓣
    g.strokeStyle = COB + '0.8)'; g.lineWidth = 2;
    g.beginPath(); g.moveTo(x + 2, 494); g.quadraticCurveTo(x + 16, 420, x + 30, 494); g.stroke();
    g.fillStyle = COB + '0.35)'; g.beginPath(); g.moveTo(x + 8, 494); g.quadraticCurveTo(x + 16, 446, x + 24, 494); g.fill();
  }
  band(498, 3);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; t.wrapS = THREE.RepeatWrapping;
  return t;
}

/* 宫灯绢面：米黄绢底 + 淡墨折枝花鸟（每面一致），上下各一道朱红绢边。
   同一张图也作 emissiveMap：夜里点亮时墨线自然压暗，读得出"绢上有画"。 */
export function makePalaceSilkTex(){
  const W = 256, H = 384;
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d');
  const lr = mulberry32(0x5E1C), lrr = (a, b) => a + lr() * (b - a);
  g.fillStyle = '#F1E4C6'; g.fillRect(0, 0, W, H);
  for (let i = 0; i < 1600; i++){ g.fillStyle = 'rgba(150,120,70,' + lrr(0.02, 0.06) + ')'; g.fillRect(lr() * W, lr() * H, 1, lrr(1, 3)); }
  g.fillStyle = '#9E2A1E'; g.fillRect(0, 0, W, 22); g.fillRect(0, H - 22, W, 22);
  g.strokeStyle = 'rgba(40,30,22,.55)'; g.lineCap = 'round';
  g.lineWidth = 4; g.beginPath(); g.moveTo(30, 300); g.bezierCurveTo(90, 250, 120, 190, 200, 120); g.stroke();
  g.lineWidth = 2; g.beginPath(); g.moveTo(120, 205); g.quadraticCurveTo(150, 215, 175, 250); g.stroke();
  for (const [x, y] of [[200, 120], [176, 250], [150, 170], [92, 262]]){
    g.fillStyle = 'rgba(176,58,64,.55)';
    for (let p = 0; p < 5; p++){ const a = p * TAU / 5; g.beginPath(); g.arc(x + Math.cos(a) * 6, y + Math.sin(a) * 6, 5, 0, TAU); g.fill(); }
    g.fillStyle = 'rgba(210,170,60,.8)'; g.beginPath(); g.arc(x, y, 2.5, 0, TAU); g.fill();
  }
  g.fillStyle = 'rgba(40,30,22,.6)';                          // 枝头小鸟（墨点写意）
  g.beginPath(); g.ellipse(160, 150, 14, 8, -0.5, 0, TAU); g.fill();
  g.beginPath(); g.arc(171, 141, 5, 0, TAU); g.fill();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}

/* polish8c 灯下纸面：自发光遮罩（中心亮、四周暗，竖向略带烛火的不匀）。
   旧版纸面自发光是"均匀一整块"，夜里在 bloom 下读成一块白板（沙箱夜景实拍：水榭格窗像几块灯箱）。
   真窗纸是被室内一两盏灯从里面照着 —— 亮在中间、边角退暗。灰度图，只作 emissiveMap。 */
export function makeLampGlowTex(){
  const S = 128;
  const c = document.createElement('canvas'); c.width = S; c.height = S;
  const g = c.getContext('2d');
  const lr = mulberry32(0x6A0E);
  const gr = g.createRadialGradient(S * 0.5, S * 0.58, S * 0.06, S * 0.5, S * 0.55, S * 0.72);
  gr.addColorStop(0, '#FFFFFF'); gr.addColorStop(0.45, '#C8C8C8'); gr.addColorStop(1, '#4A4A4A');
  g.fillStyle = gr; g.fillRect(0, 0, S, S);
  for (let i = 0; i < 40; i++){ g.fillStyle = 'rgba(0,0,0,' + (0.02 + lr() * 0.05) + ')'; g.fillRect(lr() * S, 0, 1 + lr() * 3, S); }   // 纸筋
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
