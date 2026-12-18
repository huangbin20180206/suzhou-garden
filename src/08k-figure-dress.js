// 08k-figure-dress.js — 2026-12-18 硬化批二十四：自 08b-figures.js 原 L102–L408 整块搬出（共 307 行，逐行原文未改，仅 9 行声明加 export 关键字）。
// 人物材质/贴图/躯干小工簇：figMat / SILK_ON / silkSheenColor / figSilk（丝绸 sheen，逃生口 ?silk=0）/ ROBE_WIND_ON / ROBE_HEM / hemWeight / addHemFlutter（袍摆随风，吃 WIND 的 uTime/uWindGlobal/uWindVec/uRain，逃生口 ?robewind=0，不消耗 jr()）/
//   FIG_SKIN / figSkinMat / figTexCache / figFaceTexture（36 行脸贴图，零随机；批五十四把原 L117–218 的 102 行脸窗与五官绘制抽去同文件私有 figFacePaint）/ figFaceMatA / figFaceMatC / figClothTexture（白底乘色织物贴图）/ FIG_EW / FIG_ED / profR（袍身轮廓半径线性内插）。
// 只依赖 vendor.js 的 THREE 与 01-materials.js 的 WIND；不 import 08b。08b 用 import 接回 10 名（figMat / figSilk / addHemFlutter / figSkinMat / figFaceMatA / figFaceMatC / figClothTexture / FIG_EW / FIG_ED / profR），同一绑定、调用方零改动。
import { THREE } from '../vendor.js';
import { WIND } from './01-materials.js';

export const figMat = (color, rough) => new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: 0.0, envMapIntensity: 0.3 });
/* 丝绸（2026-12-04 polish8 · 老黄："廉价感主要在人物服饰"）：旧袍是 roughness 0.92 的哑光
   MeshStandard ⇒ 无论什么颜色都读作"毛毡/塑料"。真丝缎的观感来自**掠射角的柔光（sheen）**
   —— 轮廓边、褶子背光处泛一层与本色同调、偏亮的光晕；正对光处反而不太亮。
   ⇒ MeshPhysicalMaterial：sheen 承担"缎光"，roughness 降到 0.62（仍不出塑料高光点）。
   腰带走"织金锦"：sheenColor 取淡金 —— 远看只是腰间一线暖光，近看才是金线，富而不显。
   ⚠️ material.color 原样 = FIG_PALETTE（probe/figure-audit 按 color 判色，接线断言不受影响）。
   逃生口 ?silk=0（退回旧哑光 Standard）。 */
const SILK_ON = !(typeof location !== 'undefined' && /[?&]silk=0(?:&|#|$)/.test(location.search || ''));
export function silkSheenColor(hex, gold = false){
  if (gold) return new THREE.Color(0xE0C27A);
  const c = new THREE.Color(hex);
  return c.lerp(new THREE.Color(0xFFFFFF), 0.45);
}
export const figSilk = (color, rough, { gold = false, sheen = 0.85 } = {}) => SILK_ON
  ? new THREE.MeshPhysicalMaterial({ color, roughness: Math.min(rough, 0.62), metalness: 0.0, envMapIntensity: 0.45,
      sheen, sheenRoughness: 0.38, sheenColor: silkSheenColor(color, gold) })
  : figMat(color, rough);

/* ── 袍摆随风（2026-12-04 polish7 · 自然条件下的人物响应）──────────────────────────
   以前狂风里柳条横飞、灯笼斜摆，人的袍子却纹丝不动 —— 读作"纸片人钉在地上"。
   做法：只给袍身回转体（robe）每顶点写一条 aHem 权重（下摆 1 → 膝上 0，平方衰减），
   袍材质注入一段位移：顺风向偏（底值风越大越偏）+ 小幅抖动 + 下摆微微扬起；
   雨湿袍重 ⇒ 幅度 ×(1 − 0.6·雨量)。同材质的袖 / 领 / 披没有 aHem 属性 ⇒ WebGL 默认 0，原地不动。
   吃全园 WIND 的 uTime / uWindGlobal / uWindVec / uRain（与植被同源，风向一致），CPU 每帧零开销。
   逃生口 ?robewind=0。⚠️ 不消耗任何 jr()（铁律 1：等量且同序）。 */
const ROBE_WIND_ON = !(typeof location !== 'undefined' && /[?&]robewind=0(?:&|#|$)/.test(location.search || ''));
export const ROBE_HEM = Object.freeze({ calm: 0.006, gust: 0.055, rainDamp: 0.6 });
export function hemWeight(y, hemTop){ const k = Math.max(0, 1 - y / hemTop); return k * k; }
export function addHemFlutter(robe, hemTop){
  if (!ROBE_WIND_ON) return;
  const pos = robe.geometry.attributes.position, n = pos.count, w = new Float32Array(n);
  for (let i = 0; i < n; i++) w[i] = hemWeight(pos.getY(i), hemTop);
  robe.geometry.setAttribute('aHem', new THREE.BufferAttribute(w, 1));
  const mat = robe.material;
  if (mat.userData.hemFlutter) return;
  mat.userData.hemFlutter = true;
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = WIND.uTime; sh.uniforms.uWindGlobal = WIND.uWindGlobal;
    sh.uniforms.uWindVec = WIND.uWindVec; sh.uniforms.uRain = WIND.uRain;
    sh.vertexShader = 'attribute float aHem;\nuniform float uTime;\nuniform float uWindGlobal;\nuniform vec2 uWindVec;\nuniform float uRain;\n' +
      sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
        if (aHem > 0.0){
          vec3 hW = (modelMatrix * vec4(transformed, 1.0)).xyz;
          float hG = clamp(uWindGlobal, 0.0, 1.2);
          float hPh = uTime * (2.2 + 1.6 * hG) + dot(hW.xz, vec2(3.1, 2.3));
          float hAmp = aHem * (${ROBE_HEM.calm.toFixed(4)} + ${ROBE_HEM.gust.toFixed(4)} * hG) * (1.0 - ${ROBE_HEM.rainDamp.toFixed(2)} * clamp(uRain, 0.0, 1.0));
          vec2 hD = uWindVec * hAmp * (0.55 + 0.45 * sin(hPh)) + vec2(-uWindVec.y, uWindVec.x) * hAmp * 0.18 * sin(hPh * 1.7 + 0.8);
          float hLift = aHem * hAmp * 0.25 * (0.5 + 0.5 * sin(hPh * 1.3 + 1.0));
          transformed += inverse(mat3(modelMatrix)) * vec3(hD.x, hLift, hD.y);
        }`);
  };
  mat.customProgramCacheKey = () => 'robe-hem';
}
/* ══ 半写实贴图与皮肤件（2026-10-06 · 用户选"第 3 档：半写实"）══════════════════
   此前的人物是"纯色积木"：头是一颗无脸黑球、袍是一片单色、手只到袖口为止。
   半写实升级 = 三件事，全部**程序化**（零外部文件，与 01-materials 的 Canvas 贴图同一套做法）：
   ① 脸贴图 —— 五官/肤色/发际线直接画在头球的球面 UV 上（一颗球 = 发型 + 脸）；
   ② 织物贴图 —— 袍/衣缘/腰带加织纹。⚠️ 是**白底乘色**：贴图只提供明度纹样，
      material.color 保持 FIG_PALETTE 原值 —— probe/figure-audit.mjs 的全部判色
      （同框 ΔRGB / 草坪距离 / 近黑下限 / 袍=表内色）读的都是 material.color，对 map
      零感知 ⇒ 配色门禁一条不受影响；
   ③ 皮肤件 —— 颈（填"立领顶→头底"那段透缝）与手（自袖口探出的肤色椭球；坐姿的掌
      直接由袍色换肤色）。新增几何只有"颈 + 手"两件，骨架/比例/摆位/动作一概不动
      —— 那些牵动全部道具挂点与既有门禁，不是本次的事。
   ⚠️ 纪律（每条都有出处）：
   · 贴图绘制**零随机**（建场期多抽一次随机都是布局漂移，与 jr/WR 铁律同源）；
   · 新网格的 noMerge 由 makeXxx 末尾的 root.traverse 统一打，不用另设；
   · 11-loop 的 figures 循环每帧只写 robe.scale / position / rotation / visible，
     头与材质无人碰 ⇒ 静态挂接一次生效，不存在"被每帧覆盖"的坑。 */

/* 肤色单例：不参与配色门禁（figure-audit 只认袍/腰/缘/领），全角色统一一版。
   0xEAC9A6 暖白肤——冷月夜偏灰蓝、暖阳下偏金，两头都立得住。 */
const FIG_SKIN = 0xEAC9A6;
export const figSkinMat = figMat(FIG_SKIN, 0.68);
const figTexCache = new Map();

/* 脸贴图（成人 / 孩童两版）。球面 UV 口径（THREE.SphereGeometry 默认）：
   u=0.25 的经线朝 **+z**（模型正面，与"模型正面 = +z"的全项目约定一致）、
   v=0 头顶 / v=1 头底。⇒ 脸画在贴图 x≈64（u=0.25）一列，y 就是 v 方向。
   1px ≈ 2.1mm（头周长 0.54m ÷ 256）。

   ⚠️⚠️ 2026-10-20 重画（老黄："人物造型……近看跟外星人一样"）。
   旧版是**按"3m 外可读"画的**：五官只用 2~3px 的细线勾（眼是一道上睑线 + 2px 瞳点），
   眼裂 11px、脸窗是 ±33px 的**窄长椭圆** ⇒ 0.5m 近看时：
     · 眼睛读作"一条裂缝/闭着的眼"（没有眼白、没有虹膜）⇒ 整张脸没有神；
     · 脸窗窄长 ⇒ 颧骨以下一路收成"鹅卵形"，额头只剩一条 ⇒ 读作"外星"。
   本版按**写实比例**重画（以 2.1mm/px 折算真实尺寸）：
     · 脸窗加宽到 ±36px（≈±48°，露耳脸），上下收到 top 66 / bot 192（不再是长蛋形）；
     · **睁眼**：眼白杏仁 20×13px（真实眼裂 ~28mm）+ 虹膜 8px + 瞳 3.6px + 上睑压线
       + 一点高光 —— 有眼白才有"活人"；
     · 眉加粗、唇分上下、鼻子给两处鼻孔影、颧下加一点暗面；
     · 孩童版：眼更大、脸更圆、腮红更浓。
   ⚠️ 画在**球面**上 ⇒ 正脸在 u=0.25 一列；越靠边经度越大、像素越被拉宽，
     所以五官不能画到脸窗边缘（那里已经是太阳穴了）。 */
function figFaceTexture(child){
  const key = child ? 'faceChild' : 'faceAdult';
  if (figTexCache.has(key)) return figTexCache.get(key);
  const S = 256;
  const cv = document.createElement('canvas'); cv.width = cv.height = S;
  const x = cv.getContext('2d');
  const HAIR = '#1C2029';                     // 与 FIG_HAIR 同值：发髻/总角是纯色材质，色必须一致
  x.fillStyle = HAIR; x.fillRect(0, 0, S, S); // 球面除脸窗外全是头发（后脑/顶/两侧）
  const cx = 64;                              // u = 0.25 → x = 64
  const top = child ? 70 : 66, bot = child ? 194 : 192;
  const HW = child ? 40 : 42;                 // 脸窗半宽（px）—— 加宽到 ≈±56°：
  /*   太窄 ⇒ 从 3/4 侧看过去，脸颊边上一条宽黑发带压下来，读作"头发盖住半张脸"。 */
  /* 脸窗：⚠️ 不用竖椭圆 —— 椭圆两侧等宽、下端收成"鹅卵"，是"外星脸"的形状来源。
     改成**有颧宽、有下颌线**的脸形路径：额→颞→颧→颊→下颌→下巴，左右对称。 */
  figFacePaint(x, cx, HW, top, bot, child);   // 批五十四：原内联 102 行脸贴绘图（L117–218：facePath 闭包 + save/clip 内五官明暗 + restore）原样抽去同文件 figFacePaint(…)
  /* 发际线：脸窗上缘盖回一条发弧（中额高、两鬓低）+ 两撮鬓角 */
  /* 发际线：⚠️ 旧版把发际线的**顶点画在脸窗上沿之上**（top−12）⇒ 中间那道发际线
     根本没落到额头上，额头一路顶到脸窗上沿 ⇒ "高颅顶、长脸"的外星感来源之一。
     现在顶点压到 top+16（发际线横过额头）、两侧落到 top+40（鬓角高），
     额高 = brow−hairline ≈ 17px（真人额高 ≈ 1/3 脸高）⇒ 脸的比例对了。 */
  x.fillStyle = HAIR;
  x.beginPath();
  x.moveTo(cx - HW, top + 40);
  x.quadraticCurveTo(cx, top + 16, cx + HW, top + 40);
  x.lineTo(cx + HW, top - 10); x.lineTo(cx - HW, top - 10);
  x.closePath(); x.fill();
  for (const e of [-1, 1]){
    x.beginPath();
    x.ellipse(cx + e * (HW - 2), top + 34, 5.0, 15, 0, 0, Math.PI * 2);
    x.fill();
  }
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  figTexCache.set(key, t);
  return t;
}

function figFacePaint(x, cx, HW, top, bot, child){
// 批五十四：figFaceTexture 的脸窗与五官绘制（原 L117–218，102 行）原样抽出的文件私有函数：
// 只吃 2D 上下文 x、脸窗几何（cx/HW/top/bot）与 child 开关；不碰缓存、不建贴图，逐行缩进未改。
  const facePath = () => {
    x.beginPath();
    x.moveTo(cx, top - 4);
    x.bezierCurveTo(cx + HW * 0.80, top - 4, cx + HW, top + 20, cx + HW, top + 44);
    x.bezierCurveTo(cx + HW, bot - 36, cx + HW * 0.74, bot - 13, cx + HW * 0.36, bot - 3);
    x.bezierCurveTo(cx + HW * 0.17, bot + 2, cx - HW * 0.17, bot + 2, cx - HW * 0.36, bot - 3);
    x.bezierCurveTo(cx - HW * 0.74, bot - 13, cx - HW, bot - 36, cx - HW, top + 44);
    x.bezierCurveTo(cx - HW, top + 20, cx - HW * 0.80, top - 4, cx, top - 4);
    x.closePath();
  };
  x.save();
  facePath();
  x.clip();
  x.fillStyle = '#EAC9A6'; x.fillRect(cx - 46, top - 8, 92, bot - top + 16);
  /* 皮肤立体感：额颧微亮、颌底微暗（软边带，不描轮廓线——工笔不上线） */
  const g = x.createLinearGradient(0, top, 0, bot);
  g.addColorStop(0, 'rgba(255,238,214,0.42)');
  g.addColorStop(0.42, 'rgba(255,238,214,0)');
  g.addColorStop(0.78, 'rgba(120,78,52,0.06)');
  g.addColorStop(1, 'rgba(146,96,64,0.30)');
  x.fillStyle = g; x.fillRect(cx - 46, top - 8, 92, bot - top + 16);
  /* 颧下一点暗面：把"平贴的脸"变成有颧骨的脸 */
  const cheek = x.createRadialGradient(cx, 150, 6, cx, 150, 40);
  cheek.addColorStop(0, 'rgba(150,96,62,0.16)');
  cheek.addColorStop(1, 'rgba(150,96,62,0)');
  x.fillStyle = cheek; x.fillRect(cx - 46, top - 8, 92, bot - top + 16);

  const eyeY = child ? 124 : 128;
  const eyeDX = child ? 15 : 16;              // 瞳距（真人 ≈60mm ≈ 28px ⇒ ±14px）
  const eyeW = child ? 11 : 10;               // 眼裂半宽（真实 ~14mm ≈ 6.5px…这里取整杏仁）
  const eyeH = child ? 8.4 : 7.6;             // 眼裂半高（眼白要露够，否则读作"睡眼"）
  for (const e of [-1, 1]){
    const ex = cx + e * eyeDX;
    /* 眉：一道有粗细变化的斜弧（比旧版粗 1 倍，不然近景只剩一根灰线） */
    x.strokeStyle = 'rgba(48,36,30,0.92)';
    x.lineWidth = child ? 2.8 : 2.9;
    x.lineCap = 'round';
    x.beginPath();
    x.moveTo(ex - eyeW - 2, eyeY - (child ? 15 : 17));
    x.quadraticCurveTo(ex, eyeY - (child ? 23 : 25), ex + eyeW + 2, eyeY - (child ? 16 : 18));
    x.stroke();
    /* 眼白：杏仁形（睁眼的关键 —— 没有眼白就没有"活人"） */
    x.fillStyle = '#F7F2EA';
    x.beginPath();
    x.ellipse(ex, eyeY, eyeW, eyeH, 0, 0, Math.PI * 2);
    x.fill();
    /* 虹膜 + 瞳孔 + 高光 */
    x.fillStyle = '#4A3320';
    x.beginPath(); x.arc(ex + e * 0.8, eyeY + 0.3, child ? 4.4 : 4.0, 0, Math.PI * 2); x.fill();
    x.fillStyle = '#120E12';
    x.beginPath(); x.arc(ex + e * 0.8, eyeY + 0.3, child ? 2.1 : 1.9, 0, Math.PI * 2); x.fill();
    x.fillStyle = 'rgba(255,255,255,0.9)';
    x.beginPath(); x.arc(ex + e * 0.8 - 1.3, eyeY - 1.3, 1.2, 0, Math.PI * 2); x.fill();
    /* 上睑线：压住眼白上缘（"眯着眼"就靠这一笔） */
    x.strokeStyle = 'rgba(26,18,14,0.95)';
    x.lineWidth = child ? 2.2 : 2.0;
    x.beginPath();
    x.moveTo(ex - eyeW, eyeY - 0.4);
    x.quadraticCurveTo(ex, eyeY - eyeH - 0.2, ex + eyeW, eyeY - 0.8);
    x.stroke();
    /* 下睑：一根极淡的线，别画重（画重就是"熊猫眼"） */
    x.strokeStyle = 'rgba(60,40,32,0.30)';
    x.lineWidth = 1.1;
    x.beginPath();
    x.moveTo(ex - eyeW + 1, eyeY + 1.2);
    x.quadraticCurveTo(ex, eyeY + eyeH + 0.6, ex + eyeW - 1, eyeY + 1.0);
    x.stroke();
    /* 腮红（孩子更浓） */
    x.fillStyle = child ? 'rgba(214,116,92,0.34)' : 'rgba(201,128,102,0.18)';
    x.beginPath();
    x.ellipse(ex, eyeY + (child ? 20 : 17), child ? 9 : 8, child ? 6 : 5, 0, 0, Math.PI * 2);
    x.fill();
  }
  /* 鼻：鼻梁淡影 + 鼻底 + 两个鼻孔点（不描线，描了就是哭脸） */
  x.strokeStyle = 'rgba(176,124,88,0.42)';
  x.lineWidth = 2.4; x.lineCap = 'round';
  x.beginPath(); x.moveTo(cx, eyeY + 8); x.lineTo(cx - 0.5, eyeY + 17); x.stroke();
  x.strokeStyle = 'rgba(150,96,64,0.40)';
  x.lineWidth = 1.8;
  x.beginPath(); x.moveTo(cx - 4.5, eyeY + 20); x.quadraticCurveTo(cx, eyeY + 22.5, cx + 4.5, eyeY + 20); x.stroke();
  x.fillStyle = 'rgba(120,74,50,0.45)';
  x.beginPath(); x.ellipse(cx - 3.2, eyeY + 19.6, 1.5, 1.0, 0, 0, Math.PI * 2); x.fill();
  x.beginPath(); x.ellipse(cx + 3.2, eyeY + 19.6, 1.5, 1.0, 0, 0, Math.PI * 2); x.fill();
  /* 嘴：上下唇分明的微弧（唇线只 1 遍，但上下唇的明暗要分开） */
  const my = eyeY + (child ? 30 : 28);
  x.fillStyle = 'rgba(176,96,82,0.85)';
  x.beginPath();
  x.moveTo(cx - 9, my);
  x.quadraticCurveTo(cx - 4.5, my - 2.6, cx, my - 0.6);
  x.quadraticCurveTo(cx + 4.5, my - 2.6, cx + 9, my);
  x.quadraticCurveTo(cx, my + 5.2, cx - 9, my);
  x.closePath(); x.fill();
  x.strokeStyle = 'rgba(140,70,62,0.95)';
  x.lineWidth = child ? 2.0 : 1.8;
  x.beginPath();
  x.moveTo(cx - 9, my);
  x.quadraticCurveTo(cx, my + 3.4, cx + 9, my);
  x.stroke();
  /* 下巴投影一点，别让下巴糊成一团 */
  x.fillStyle = 'rgba(150,96,64,0.10)';
  x.beginPath(); x.ellipse(cx, my + 11, 10, 4, 0, 0, Math.PI * 2); x.fill();
  x.restore();
}

/* 脸材质单例 ×2（成人/孩童）：头材质无人改属性，共享最省。 */
export const figFaceMatA = new THREE.MeshStandardMaterial({ map: figFaceTexture(false), roughness: 0.62, metalness: 0.0, envMapIntensity: 0.35 });
export const figFaceMatC = new THREE.MeshStandardMaterial({ map: figFaceTexture(true), roughness: 0.62, metalness: 0.0, envMapIntensity: 0.35 });

/* 织物贴图（白底乘色）：只提供明度纹样，material.color 继续由 FIG_PALETTE 决定。
   纹样周期按实物尺度：袍身周长 ~1.2m 铺满 256px ⇒ 1px≈4.7mm —— 斜纹 6px≈2.8cm、
   团花 128px≈60cm、腰带菱格 16px≈7.5cm。三种纹样对应三处材质。 */
export function figClothTexture(kind){
  const key = 'cloth_' + kind;
  if (figTexCache.has(key)) return figTexCache.get(key);
  const S = 256;
  const cv = document.createElement('canvas'); cv.width = cv.height = S;
  const x = cv.getContext('2d');
  x.fillStyle = '#FFFFFF'; x.fillRect(0, 0, S, S);
  if (kind === 'robe'){
    /* 45° 斜纹（缎纹底） */
    x.strokeStyle = 'rgba(0,0,0,0.05)'; x.lineWidth = 2;
    for (let i = -S; i < S * 2; i += 6){
      x.beginPath(); x.moveTo(i, 0); x.lineTo(i + S, S); x.stroke();
    }
    /* 暗团花：两圈四瓣花交错（低对比 —— 远看是"缎面有货"，近看才见花） */
    x.strokeStyle = 'rgba(0,0,0,0.07)'; x.lineWidth = 1.5;   // polish8：团花暗纹 0.045→0.07（配合缎光，近看才读得出"有货"）
    for (const gy of [0, 128]) for (const gx of [0, 128]){
      for (const r of [22, 40]){
        for (let k = 0; k < 4; k++){
          const a = k * Math.PI / 2 + (r === 22 ? 0 : Math.PI / 4);
          x.beginPath();
          x.ellipse(gx + Math.cos(a) * r * 0.62, gy + Math.sin(a) * r * 0.62, r * 0.42, r * 0.20, a, 0, Math.PI * 2);
          x.stroke();
        }
      }
      x.beginPath(); x.arc(gx, gy, 6, 0, Math.PI * 2); x.stroke();
    }
  } else if (kind === 'trim'){
    /* 平纹细格（衣缘的"织边"感） */
    x.strokeStyle = 'rgba(0,0,0,0.05)'; x.lineWidth = 1;
    for (let i = 0; i <= S; i += 4){
      x.beginPath(); x.moveTo(i, 0); x.lineTo(i, S); x.stroke();
      x.beginPath(); x.moveTo(0, i); x.lineTo(S, i); x.stroke();
    }
  } else {
    /* 织锦菱纹（腰带）：双向斜线成菱格 + 隔点小点 */
    x.strokeStyle = 'rgba(0,0,0,0.08)'; x.lineWidth = 1.6;
    for (let i = -S; i < S * 2; i += 16){
      x.beginPath(); x.moveTo(i, 0); x.lineTo(i + S, S); x.stroke();
      x.beginPath(); x.moveTo(i + S, 0); x.lineTo(i, S); x.stroke();
    }
    x.fillStyle = 'rgba(0,0,0,0.10)';
    for (let iy = 0; iy <= S; iy += 16) for (let ix = 0; ix <= S; ix += 16){
      if (((ix + iy) / 16) % 2 === 0){ x.beginPath(); x.arc(ix, iy, 2, 0, Math.PI * 2); x.fill(); }
    }
  }
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  figTexCache.set(key, t);
  return t;
}
/* 躯干截面不是正圆（2026-09-18 第六轮 · 老黄选 B）。
   病根：袍身是 LatheGeometry（回转体），肩宽 = 2×0.186 = 0.37m，而头宽 0.172m
   → **肩只有 2.15 个头宽**（真人 ≈3），远看就是个保龄球瓶。这是"不像人"的最大来源，
   比配色影响大得多。修法是给**躯干层**一个椭圆缩放（横向 +15%、前后压扁 18%），
   ⚠️ 但**不能压整个 Group** —— 那样头也被压成扁球（头本来就该比肩更接近球）。
   所以 makeScholar/makeChildScholar 都是两层：外层 root（位置/朝向/整体缩放）+ 内层 body（椭圆截面），
   头挂在 root 上、不参与椭圆缩放。 */
export const FIG_EW = 1.15, FIG_ED = 0.82;
/* 袍身轮廓半径的线性内插（prof 是 LatheGeometry 的 Vector2 数组）。
   交领衣缘要**贴着弧面**走 —— z 必须由半径算出来，不能猜（猜了不是穿模就是悬空）。 */
export function profR(prof, y){
  for (let i = 0; i < prof.length - 1; i++){
    const a = prof[i], b = prof[i + 1];
    if (y >= a.y && y <= b.y) return a.x + (b.x - a.x) * (y - a.y) / (b.y - a.y);
  }
  return prof[prof.length - 1].x;
}
