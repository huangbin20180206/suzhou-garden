// 08i-hero-stale.js — 特置立峰·云根（太湖石立峰 + 石矶 + 两伴石 + 石根草叶 + 题名石刻 + 机位回填）
//   （2026-12-18 硬化批十八，从 08-assemble.js 原 L493–862 共 370 行整簇搬出：横幅注释、HERO_POS 预计算块与 heroStones 整个回调。）
//   为什么整簇搬：08-assemble.js 1019 行超 800 行软限；这一簇自包含（只向 world 添对象、只回填 VIEWPOINTS 的 hero/stele 两条），
//   搬前搬后都不向 08-assemble 回供返回值。原文逐字节保留，只有两行改动（纯语法升降，无语义）：
//     L510 `deferBootFirst('立峰·云根', function heroStones(){` → `export function heroStones(){`
//     L862 `});` → `}`
//   ⚠️ 登记行（deferBootFirst）没有搬走，留在 08-assemble 原位：deferBootFirst 是 unshift 插队登记，立峰是最后一个 unshift 的 ⇒ 排队首；
//      若让本模块在顶层自行登记，ESM 先求值依赖（早于 08-assemble 里的 马厩/花圃/竹 登记），unshift 次序反转 ⇒ 队序会变成 花圃 → 马厩 → 立峰。
//      HERO_POS 仍在顶层同步算出（几个乘加，不吃随机流），08-assemble 门面 import 后照旧 export 给 11-loop / 11f-yuanqian / main。
//   依赖方向：vendor / 00-config / 09-lights / 02-scene / 06e-assets / 06h-rock / 06c-organs / 05-water / 03-factory / 01-materials / 08g-walk-cam；
//   不 import 08-assemble（无环；VIEWPOINTS 直接从 08g-walk-cam 取，只有函数体内读、运行时早已由 buildViewpoints 赋值）。
import { THREE } from '../vendor.js';
import { TAU, CFG, mulberry32, rnd, bootMark } from './00-config.js';
import { validateGeometry } from './09-lights.js';
import { world, camera } from './02-scene.js';
import { loadAssetOnce } from './06e-assets.js';
import { makeTaihuHeroGeo, BOULDER_LEGACY } from './06h-rock.js';
import { makeReedBladeGeo } from './06c-organs.js';
import { POND_RADII, markUnderwater } from './05-water.js';
import { mesh } from './03-factory.js';
import { MAT, rockNormalTex, registerWeatherRoles } from './01-materials.js';
import { VIEWPOINTS } from './08g-walk-cam.js';

/* ══ 特置立峰 · 池南岸水际的太湖石（样稿）══
   与峰群的分工：假山群是「掇山」（成组的山体，挡南墙、作对景），
   这里是「特置」（单块立峰，瘦漏透，贴着水面，配石根草叶）——
   参考的是水墨立石的构图：一石、一水、一倒影、几丛草。
   位置不写死坐标，而是由池岸半径表反推（POND_RADII 是角向 160 格的岸线半径）：
   取 0.95 倍 → 距岸约 1.3m 的浅水区；池形将来微调，石头也不会跑到岸上或池心。
   ⚠️ 入土深度必须按 makePondBed 的碗形公式反算：这个半径上池底已经 -0.9m 深，
   照原来"沉 0.5m"会**浮在水里**。 */
/* P1-4：HERO_POS 同步算出（几个乘加而已）—— VIEWPOINTS 初始化与 __garden 探针
   都要读它；真正贵的 SDF 几何延迟到首帧之后（deferBoot）。 */
export let HERO_POS = null;
{
  const ang0 = Math.PI * 0.67;
  const ki0  = Math.round((ang0 / TAU) * POND_RADII.length) % POND_RADII.length;
  const rw0  = POND_RADII[ki0] * 0.95;
  HERO_POS = new THREE.Vector3(Math.cos(ang0) * rw0, 0, Math.sin(ang0) * rw0);
}
function addHeroShelf(hx, hz, sink){
  /* ── 石矶（底座）──
     名石的价值有一半在"被安置"。原来它从水里直接长出来，看着像插进去的；
     垫一层低平的岩石让它"坐"住。高度按池底反算：底要埋进淤泥，顶要露出水面 30~40cm。 */
  const shelf = mesh(makeTaihuHeroGeo({
    height: 0.34 + sink * 0.62, baseR: 1.55, seed: 77, sink: sink * 0.62 + 0.10,
    holeCount: 1, eyeRatio: 0, cell: 0.11, fine: false, furrowMul: 0.55,
    main: [0.78, 0.62], sec: [0.62, 0.44], bump: [0.34, 0.22],
    lean: [0.10, 0.28], biteN: 2, biteR: [0.45, 0.70], biteD: [1.15, 1.55],
  }), MAT.taihuHero, { name:'taihuShelf' });
  shelf.position.set(hx, 0, hz);
  shelf.rotation.y = 0.62 + 0.9;
  markUnderwater(shelf);
  world.add(shelf);
  validateGeometry(shelf.geometry, 'taihuShelf');
}

function addHeroMain(hx, hz, sink, shoreR, t0){
  const heroSrc = (()=>{ try { return new URLSearchParams(location.search).get('heroSrc') === 'glb' ? 'glb' : 'proc'; } catch { return 'proc'; } })();
  if (heroSrc === 'proc'){
    /* ── 原程序化主峰（回滚档，一字未动） ── */
    const hero = mesh(makeTaihuHeroGeo({
      height: 4.5, baseR: 0.80, seed: 11, sink: sink, holeCount: 9, eyeRatio: 0.25,
      main: [0.70, 0.36], sec: [0.47, 0.22], bump: [0.24, 0.13],
      lean: [0.85, 1.10], biteN: 4, biteR: [0.42, 0.68], biteD: [1.05, 1.45],
      furrowMul: 1.10, foot: [0.95, 0.28],
    }), MAT.taihuHero, { name:'taihuHero' });
    hero.position.set(hx, 0, hz);
    hero.rotation.y = 0.62;
    hero.userData.noMerge = true;                // ⚠️ 顶点色（AO/水线）会被几何合并丢掉
    markUnderwater(hero);                        // 同上：立峰站在池底上，水下段 1.24m
    world.add(hero);
    validateGeometry(hero.geometry, 'taihuHero');
  console.log('[特置立峰·proc 档] 位置 (' + hx.toFixed(2) + ', ' + hz.toFixed(2) + ') 岸半径 ' + shoreR.toFixed(2)
              + ' 入土 ' + sink.toFixed(2) + 'm 面数 ' + hero.geometry.userData.tris
              + ' 法线一致率 ' + hero.geometry.userData.normalAgree
              + ' 连通分量 ' + hero.geometry.userData.islands
              + ' 苔痕 ' + (hero.geometry.userData.mossVerts || 0)
              + ' 透光缘 ' + (hero.geometry.userData.sssVerts || 0)
              + ' 用时 ' + (performance.now() - t0).toFixed(0) + 'ms');
  } else {
    /* ── CC0 试水件（boulder_01，试水 · 不回滚到此处即不生效） ── */
    /* ⚠️ 与 13-preload 同写法：url 带 assets/ 前缀（同 placeAssets('assets/Turtle.glb', ...)）。 */
    loadAssetOnce('assets/boulder-hero.glb', 4.49, (sv)=>{
      const holder = new THREE.Group();
      holder.name = 'taihuHero';
      holder.position.set(hx, -sink, hz);
      holder.rotation.y = 0.62;
      holder.add(sv);
      holder.userData.noMerge = true;            // 防几何 merge 吃掉模板归一化偏移（Koi 同机制）
      holder.traverse(o1=>{ if (o1.isMesh){ o1.castShadow = true; o1.receiveShadow = true; } });
      markUnderwater(holder);                    // 立峰站池底，水下段与原峰同口径
      world.add(holder);
      refillHeroViewpoint(hx, hz);                            // 机位回填（同一几何反算，proc/glb 同prefab）
      console.log('[特置立峰·GLB 试水] 位置 (' + hx.toFixed(2) + ', ' + hz.toFixed(2)
                  + ') 入土 ' + sink.toFixed(2) + 'm / 面数 66122（Blender 实测）'
                  + ' / 包体 5.94MB / 立姿 1.27×1.00×1.83m');
    });
  }
  return heroSrc;
}

function addHeroCompanions(hx, hz, bedAt){
  /* 伴石：同源生成、小一号，一块半浸 —— 单独一块立石在实景里像"插上去的" */
  /* ⚠️ 伴石沉深了会变成棕色"木桩"（样张实测：入土 1.0m / 石高 1.15m → 87% 没在水下，
     整块被水线渍带压成深褐）。改成矮而宽、只埋 25cm，露出水面才有"伴石"的读法。 */
  /* ⚠️ 隧道的 span 只截 **y** 方向，水平方向不受限 —— 瘦石体会被隧道在侧面切出豁口：
     探针实测旧参数（0.85/0.42、3 孔）的伴石出现 19 个边界环、透孔数为负（挖出的是豁口不是孔）。
     把高/baseR 压到 ≤1.5、孔数减到 2 后边界环降到 15/3 —— 仍不是闭合曲面。
     根因有两个：① 隧道全长 L≈2.9m 远超石体半宽(~1.65×baseR≈0.9m)，圆柱在锥形侧面拖出
     **长沟型豁口**（tunLen 收短到 2.4×baseR 即修复）；② 更狠的是**侧向咬缺球**半径 0.28~0.5m、
     咬进 0.55~0.83m 深，而伴石半宽才 0.9m —— 球缺直接把瘦石体侧面**咬穿**（实测 baseR 0.55 的
     伴石 biteN=3 时边界环 15，biteN=0 后才降）。主立峰半宽 1.16m 所以两样都不受影响。
     tunLen/biteN 都是纯几何参数；rndH 是 seed 独立流，改变只影响伴石自己的孔位，全园随机不漂移。
     半浸水里被水面/池底截断的开口是合理的，门禁只额外卡豁口环数。 */
  const comps = [[1.45, -0.55, 0.80, 0.55, 2.2, 21], [-1.25, 0.68, 0.62, 0.48, -0.8, 34]];
  for (const c of comps){
    const px = hx + c[0], pz = hz + c[1];
    const cs = Math.max(0.25, Math.abs(bedAt(px, pz)) - 0.30);
    const m = mesh(makeTaihuHeroGeo({ height: c[2], baseR: c[3], seed: c[5], sink: cs,
                                      holeCount: 2, cell: 0.05,
                                      tunLen: c[3] * 2.4,
                                      biteN: 0 }),
                   MAT.taihuHero, { name:'taihuCompanion' });
    m.position.set(px, 0, pz);
    m.rotation.y = c[4];
    m.userData.noMerge = true;
    markUnderwater(m);                           // 伴石同立峰：坐落在池底，水下段 0.31~0.81m
    world.add(m);
    validateGeometry(m.geometry, 'taihuCompanion');
  }
}

function addHeroRootReeds(hx, hz){
  /* 石根草叶（参考图里那几丛）：独立随机流 —— 不消耗全局 rnd，
     否则 rr() 序列整体后移，全园布局会跟着变（隐蔽的全场改动）。 */
  const rrH = mulberry32(4242);
  const blades = new THREE.InstancedMesh(makeReedBladeGeo(1.5), MAT.reed, 30);
  blades.castShadow = false; blades.receiveShadow = true;
  const mm = new THREE.Matrix4(), pp = new THREE.Vector3(), qq = new THREE.Quaternion(), ss = new THREE.Vector3();
  for (let i = 0; i < 30; i++){
    const a = rrH() * TAU, rad = 1.1 + rrH() * 1.6;
    pp.set(hx + Math.cos(a) * rad, CFG.water - 0.05, hz + Math.sin(a) * rad * 0.7);
    qq.setFromEuler(new THREE.Euler(rrH() * 0.5 - 0.25, rrH() * TAU, rrH() * 0.5 - 0.25));
    ss.set(1, 0.6 + rrH() * 0.9, 1);
    mm.compose(pp, qq, ss);
    blades.setMatrixAt(i, mm);
  }
  blades.instanceMatrix.needsUpdate = true;
  /* 石根草叶：绕立峰 1.1~2.7m 铺开，而立峰在池内 —— 草叶根部 y = CFG.water − 0.05
     就是**水下**，所以这一丛也得进折射层（下探 0.28m；探针实测它压在池内 4.8m）。 */
  markUnderwater(blades);
  world.add(blades);
}

function placeHeroStele(hx, hz){
  /* ── 云根题名石：横卧卵石，左肩略高、右端收尖，半埋岸土；无碑座与边框。 ──
     ⚠️ 落位必须在**池局部坐标**里算，并把半径钳到岸线之外：
     · 池心在世界 (0,·,3)（水面/池底/驳岸三处一致），而 hero.position 用的是世界坐标，
       原来直接拿 (hx,hz) 当"相对池心的方向" —— 少减了那 3m，方向偏了约 17°；
     · 更糟的是"立峰外侧 3.2m + 侧向 2.6m"推出来的点**仍在池形内**（探针实测
       insidePond=true），题名石等于半泡在水里。这里把半径下限钉成 岸线 + 1.10m。 */
  const hLx = hx, hLz = hz - 3;                       // 立峰的池局部坐标
  const rr0 = Math.hypot(hLx, hLz) || 1;
  const ox = hLx / rr0, oz = hLz / rr0;               // 池心 → 立峰
  /* ── 视线缺陷 ③（2026-09-18 解决 · 方案 A：给题名石一个**专用近观机位**）──
     现象：题名石在**立峰正后方**，从立峰机位看过去，视线先撞伴石再撞立峰
     （首个命中 taihuCompanion@10.97，接着 taihuHero@11.51/12.14，字心在 12.5m），刻字面被挡死。
     · 为什么 stone-audit 一直绿：「刻字面朝向池心 dot>0.7」只查**法线朝向**，
       而题名石的法线正是朝池心 —— 朝向对、视线不通。所以视线必须用射线判据守，
       现在由 stele-legibility 从 `stele`（云根近观）机位做**硬判定**。
     · 为什么不靠"把题名石侧移让开"：试过侧向 2.6→6.4m，位移 3.7m 后又被 LotusPlant@7.83 挡住，
       而且题名石按设计是**立峰的石刻配对**，挪远就不再"配对"（属构图变更）。
     · 最终解法 = 两条，缺一不可：
       ① 沿**径向**把石头退到岸线外 0.50m（见下面 STELE_SHORE_PAD 的长注释）——
          径向进出不改变方位角，配对关系不动；
       ② 新增 `stele` 机位（VIEWPOINTS 里占位、装配时按实测字心/法线回填，见本段末尾），
          并把 OrbitControls 的 minDistance 从 9 放开到该机位的 2.2 —— 2.8m 的近观距离
          否则会被 controls.update() 每帧弹回 9m。 */
  const sLx0 = hLx + ox * 3.2 + oz * 2.6;             // 再往外 3.2m、侧向 2.6m
  const sLz0 = hLz + oz * 3.2 - ox * 2.6;
  const sAng = Math.atan2(sLz0, sLx0);
  const kS = Math.round((((sAng % TAU) + TAU) % TAU) / TAU * POND_RADII.length) % POND_RADII.length;
  const shoreS = POND_RADII[kS] / 0.92;               // POND_RADII 是岸线的 0.92 倍
  /* ⚠️ 岸线外余量 1.10m 是**错的**（2026-09-18 射线实测，probe/stele-block）。
     这一带的岸是**两级台地**：水侧下台地地表 y ≈ 0.06(水)/0.18/0.38/0.52，
     而岸内上台地 y ≈ 1.0 以上；两级之间在**字心正前方 +0.2m** 处有一道约 0.5m 高的岸坎，
     坎顶 y ≈ 1.00~1.06。放在 1.10m 余量上 → 石头正好坐在**上台地边缘**，
     字心（y=0.95）比身前 20cm 的坎顶还低 → 从水侧**任何距离、任何高度**打射线，
     首个命中都是 mergedStatic 坎顶（命中点离字心仅 0.1~0.2m）：实测 3 个距离 × 11 个高度
     = 33 发**全部被挡**。视觉侧（agnes 读图）也独立给出"地面棱线横在字面前方、字面基本被盖住"。
     退到 0.50m 余量 → 整块石头落到**下台地**、岸坎退到刻字面**身后约 0.5m** → 水侧视野无遮挡；
     且仍离水面 1.3m，仍是"岸上题名"，不是半泡在水里。
     ⚠️ 方位角 sAng 不变 —— 只沿径向进出，题名石与立峰的**配对关系（石刻配对）不动**。 */
  const STELE_SHORE_PAD = 0.50;
  const sRad = Math.max(Math.hypot(sLx0, sLz0), shoreS + STELE_SHORE_PAD);
  const sLx = Math.cos(sAng) * sRad, sLz = Math.sin(sAng) * sRad;
  const sx = sLx, sz = sLz + 3;                       // 回到世界坐标
  const stele = new THREE.Group();
  stele.name = 'steleGroup';        // 探针按名定位；'stele' 是里面的石片（无旋转、位置在原点）
  /* ⚠️ 落位高度**不能写死 y=0**。题名石是"半埋岸土"的卧石，而 y=0 只是**名义**地面 ——
     实测这一带的岸面 / 驳石顶面在 **y ≈ 0.50m**，而字心只有 y ≈ 0.40，
     等于**刻字被压在岸面之下**。射线实测（probe/stele-viewpoint）：
     从字心正前方 8 个方位 × 4 个距离 × 3 个高度，共 300 个候选机位，**通畅数 = 0**，
     最前面挡着的一律是 mergedStatic 岸面（0.92~2.5m，顶面 y ≈ 0.49~0.50）。
     ⚠️ 别改成"从上往下打射线取地面高度"：那条射线会先命中上方的**屋檐/围墙**，
     实测给出 y = 6.77 的假地面，直接把石头吊到半空（试过，已回退）。
     所以这里写成**显式常量**并把量出来的依据留在注释里。抬 0.55m → 字心 y ≈ 0.95，
     稳稳压过岸面，同时石底仍在岸面附近、不悬空。 */
  const STELE_LIFT = 0.55;
  stele.position.set(sx, STELE_LIFT, sz);
  /* 刻字面（局部 +z）朝向池心：Ry(θ)·(0,0,1) = (sinθ,0,cosθ)，要等于 (-sLx,-sLz)/|·| */
  stele.rotation.y = Math.atan2(-sLx, -sLz);
  return { stele, sx, sz };
}

function makeHeroSteleTexture(){
  const rndName = mulberry32(62419);
  const cName = document.createElement('canvas');
  cName.width = 1024; cName.height = 512;
  const ink = cName.getContext('2d');
  ink.fillStyle = '#899894'; ink.fillRect(0, 0, 1024, 512);
  for (let i = 0; i < 1800; i++){
    ink.fillStyle = rndName() < 0.5 ? 'rgba(43,60,59,.07)' : 'rgba(220,228,219,.10)';
    ink.beginPath(); ink.arc(rndName() * 1024, rndName() * 512, 0.8 + rndName() * 3.4, 0, TAU); ink.fill();
  }
  ink.font = '205px "STXingkai","华文行楷","KaiTi","楷体",serif';
  ink.textAlign = 'center'; ink.textBaseline = 'middle';
  /* ⚠️ 字色的对比度要按**渲染后**定，不是贴图上好看就行（pixel-probe 实测）：
     原字号 170px / 字色 #344943(L50) 在贴图上 L 对比 90，但经环境光+色调映射后
     深色字被整体抬高，实拍中心区跨度只有 36、暗像素仅 0.05% → 完全读不出。
     加深到 #1B2927(L33) 并把字号提到 205px，让渲染后仍留得住对比。 */
  for (const [ch, x, y] of [['云', 375, 251], ['根', 649, 263]]){
    ink.fillStyle = 'rgba(218,231,219,.55)'; ink.fillText(ch, x + 3, y + 4);
    ink.lineWidth = 5; ink.strokeStyle = '#1B2927'; ink.strokeText(ch, x, y);
    ink.fillStyle = '#1B2927'; ink.fillText(ch, x, y);
  }
  const nameTex = new THREE.CanvasTexture(cName);
  nameTex.colorSpace = THREE.SRGBColorSpace; nameTex.anisotropy = 8;
  /* 旧 makeSteleTex 固定消耗 900×5 次 rnd；保留原游标推进，后续全园布局不漂移。
     新纹理与石形不使用这个流，改变斑点数量也不会改变全园随机序列。 */
  for (let i = 0; i < 4500; i++) rnd();
  return nameTex;
}

function buildHeroSteleGeometry(nameTex){
  /* polish10：detail 3（three 的 detail 是每边 n+1 段 ⇒ 只有 320 面）+ 非索引 computeVertexNormals
     = 逐面平法线，近观机位 stele 下读成"多面体纸模"。改 detail 11（2880 面）并在下方按同位顶点
     合并法线（平滑），三角仍逐面独立 ⇒ 下面按材质排序切段的逻辑一字不动。?boulder=ico 回旧。 */
  const nameGeo = new THREE.IcosahedronGeometry(1, BOULDER_LEGACY ? 3 : 11);
  const np = nameGeo.attributes.position, nuv = nameGeo.attributes.uv;
  for (let i = 0; i < np.count; i++){
    const x = np.getX(i), y = np.getY(i), z = np.getZ(i);
    // 连续噪声保证重复顶点同位，不用逐顶点随机抖动制造裂缝。
    const wear = 1 + 0.075 * Math.sin(x * 7 + y * 5) * Math.cos(z * 6 - x * 3)
                   + 0.035 * Math.sin(y * 13 + z * 9);
    const px = x * 1.38 * wear + 0.09 * y;
    const py = y * 0.52 * wear * (1 - 0.16 * x) - 0.045 * x;
    const pz = Math.min(z * 0.55 * wear, 0.27 + py * 0.07);
    np.setXYZ(i, px, py + 0.40, pz);
    nuv.setXY(i, px / 3.0 + 0.5, py / 1.2 + 0.5);
  }
  nameGeo.computeVertexNormals();
  if (!BOULDER_LEGACY){
    /* 同位顶点法线求和再归一（面法线已按面积加权：computeVertexNormals 在非索引几何上给的是单位面法线，
       这里再乘面积）。前脸是 min() 压出的平面，平面内各面法线相同，平均后仍是平的；只有脸缘一圈被圆掉。 */
    const nn = nameGeo.attributes.normal, acc = new Map();
    const key = (i)=> Math.round(np.getX(i) * 1e4) + ',' + Math.round(np.getY(i) * 1e4) + ',' + Math.round(np.getZ(i) * 1e4);
    const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3();
    for (let t = 0; t < np.count; t += 3){
      _a.fromBufferAttribute(np, t); _b.fromBufferAttribute(np, t + 1); _c.fromBufferAttribute(np, t + 2);
      const area = _b.sub(_a).cross(_c.sub(_a)).length() * 0.5;
      for (let j = 0; j < 3; j++){
        const k = key(t + j); let v = acc.get(k);
        if (!v){ v = [0, 0, 0]; acc.set(k, v); }
        v[0] += nn.getX(t + j) * area; v[1] += nn.getY(t + j) * area; v[2] += nn.getZ(t + j) * area;
      }
    }
    for (let i = 0; i < np.count; i++){
      const v = acc.get(key(i)), l = Math.hypot(v[0], v[1], v[2]) || 1;
      nn.setXYZ(i, v[0] / l, v[1] / l, v[2] / l);
    }
    nn.needsUpdate = true;
  }
  /* 刻字直接映在朝池石面，背部和侧壁用同色石材，不叠矩形牌片。
     ⚠️ 分组必须**先按材质排序再切段**：原来按三角形原顺序逐段切，材质在 0/1 之间来回跳，
     一块石头切出 31 个 group = 31 次 draw call（探针实测）。排序后恒为 2 段。
     只重排 index、不动顶点属性 —— 顶点是逐三角形独立的（Icosahedron 非索引几何），
     换序不破坏任何东西。 */
  const triN = Math.floor(np.count / 3);
  const triArr = new Array(triN);
  for (let i = 0; i < triN; i++){
    const a = i * 3, b = a + 1, c = a + 2;
    triArr[i] = [a, b, c, (np.getZ(a) > 0.20 && np.getZ(b) > 0.20 && np.getZ(c) > 0.20) ? 1 : 0];
  }
  triArr.sort((p, q) => p[3] - q[3]);
  const newIdx = new Uint32Array(triN * 3);
  /* ⚠️ addGroup(start, count) 的 start 与 count **同为单位**（有 index 时都按 index 项数计）。
     这里曾把 gStart 存成**三角形序号**、count 却乘了 3，两者错位：排序后刻字段从第 k 个三角形
     起，start 被写成 k 而非 3k → 刻字材质被贴到中间 80 个随机三角形上（字被抹成一片），
     而真正的刻字面 [3k, 3N) 落在所有 group 之外、根本不被绘制（石front面直接缺一块）。
     这类错不报错、不崩、渲染也"有东西"，只有结构断言能守 —— 见 stele-legibility 的 group 铺满判据。 */
  nameGeo.clearGroups();
  let gStart = 0, gMat = triArr.length ? triArr[0][3] : 0;
  for (let i = 0; i < triN; i++){
    const t = triArr[i];
    newIdx[i * 3] = t[0]; newIdx[i * 3 + 1] = t[1]; newIdx[i * 3 + 2] = t[2];
    if (t[3] !== gMat){
      nameGeo.addGroup(gStart, i * 3 - gStart, gMat);
      gStart = i * 3; gMat = t[3];
    }
  }
  if (triN) nameGeo.addGroup(gStart, triN * 3 - gStart, gMat);
  nameGeo.setIndex(new THREE.BufferAttribute(newIdx, 1));
  const stoneMat = new THREE.MeshStandardMaterial({ color:0x899894, normalMap:rockNormalTex,
    normalScale:new THREE.Vector2(0.3, 0.3), roughness:0.94, metalness:0, envMapIntensity:0.35 });
  const faceMat = stoneMat.clone(); faceMat.color.set(0xffffff); faceMat.map = nameTex;
  /* ⚠️ 这里原来只登记了 wet —— 石头能打湿、却不积雪，而园里其它石头（taihu/rock/
     stone/riverStone…）全在 SNOW_COVER_MATS 里，只有这块 hero 机位的主角是光板。
     形状是"同一处调用只登记了一半"（2026-09-20 盘点抓到）。
     faceMat（刻字面）**故意**不进雪表：雪盖住刻字 = 题名不可读，那正是 stele-legibility
     门禁在守的东西。克隆发生在登记之前，所以它不会被 stoneMat 的登记带进去。 */
  registerWeatherRoles(stoneMat, { snow:1, wet:1 }); registerWeatherRoles(faceMat, { wet:1 });
  const slab = mesh(nameGeo, [stoneMat, faceMat], { name:'stele' });
  slab.userData.noMerge = true;
  return { nameGeo, np, slab };
}

function refillHeroViewpoint(hx, hz){
  const ho = world.children.find(o => o.name === 'taihuHero');
  if (!ho) return;
  const out2 = new THREE.Vector3(hx, 0, hz).normalize();
  const side2 = new THREE.Vector3(-out2.z, 0, out2.x);
  const bb2 = new THREE.Box3().setFromObject(ho);
  const need2 = (bb2.max.y - bb2.min.y) * 0.72 + 2.6;
  const dist2 = (need2 / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2))) * 1.5;
  const vp = VIEWPOINTS.find(v => v.id === 'hero');
  if (vp){
    /* ⚠️⚠️ 2026-10-24：这两行必须与 08d-tour 的 buildViewpoints 同步改（实测 1.18m 时
       相机是"站在池子里"的，正前方 1.8m 就是荷花丛 ⇒ 整站看到的是一朵大荷花）。
       抬到 2.75m 后近处花叶落到画面下缘之外。改这里之前先读 08d-tour 的同款注释。 */
    const camY = Math.max(1.35 + (dist2 - 12) * 0.10, 2.75);
    vp.pos.set(hx - out2.x * dist2 + side2.x * dist2 * 0.20, camY,
               hz - out2.z * dist2 + side2.z * dist2 * 0.20);
    vp.target.set(hx, Math.max(bb2.max.y * 0.46, 1.70), hz);
  }
}

function fillSteleViewpoint(stele, nameGeo, np, slab){
  /* 「云根」近观机位回填：字心 = 刻字面 group（materialIndex 1）全部顶点的局部均值 →
     世界坐标（与探针 probe/stele-legibility.mjs 同款取法，不写死坐标）。
     D = 2.8m：fov 46° / 16:9 下，石头 2.9m 的长边约占画幅 68%，两字尺寸是净室判据的 0.68 倍。
     视高 1.55m 是"站在水边平视略俯"的高度 —— 字心才 0.95m，压太低会变成仰视。
     ⚠️ 这里必须自己 updateWorldMatrix：stones 是延迟批里刚 add 进去的，matrixWorld 还是上一帧的
     （未渲染过 = 单位矩阵），直接用会算出"石头在世界原点"的假坐标。 */
  {
    stele.updateWorldMatrix(true, true);
    const gp = nameGeo.groups.find(g => g.materialIndex === 1);
    const cenL = new THREE.Vector3();
    for (let k = gp.start; k < gp.start + gp.count; k++){
      const vi = nameGeo.index.getX(k);
      cenL.add(new THREE.Vector3(np.getX(vi), np.getY(vi), np.getZ(vi)));
    }
    cenL.divideScalar(gp.count);
    const cenW = cenL.clone().applyMatrix4(slab.matrixWorld);
    const nrmW = new THREE.Vector3(0, 0, 1)
      .applyQuaternion(stele.getWorldQuaternion(new THREE.Quaternion())).normalize();
    const vpS = VIEWPOINTS.find(v => v.id === 'stele');
    if (vpS){
      const D = 2.8;
      vpS.pos.set(cenW.x + nrmW.x * D, 1.55, cenW.z + nrmW.z * D);
      vpS.target.set(cenW.x, cenW.y, cenW.z);
    }
  }
}

export function heroStones(){
  try {
    const ang = Math.PI * 0.67;                 // 池南偏西：与远香堂隔水对望、西假山作背景
    const ki  = Math.round((ang / TAU) * POND_RADII.length) % POND_RADII.length;
    const shoreR = POND_RADII[ki] / 0.92;       // POND_RADII 已是岸线的 0.92 倍
    const bedAt = (px, pz)=>{
      const u = Math.min(0.99, Math.hypot(px, pz) / shoreR);
      return -(0.34 + (1.45 - 0.34) * Math.sqrt(Math.max(0, 1 - u * u)));   // 同 makePondBed
    };
    const rw = POND_RADII[ki] * 0.95;
    const hx = Math.cos(ang) * rw, hz = Math.sin(ang) * rw;
    const sink = Math.abs(bedAt(hx, hz)) + 0.30;   // 埋进池底 30cm
    const t0 = performance.now();
    addHeroShelf(hx, hz, sink);
    /* ── 云根石组整套入折射层 ──
       ⚠️ 立峰不是"岸边石"，它**站在池底上**：落位半径 `rw = POND_RADII[ki] * 0.95`
          （POND_RADII 本身已是岸线的 0.92 倍 → 立峰在真实岸线内约 13% 半径处），
          而 `sink = |bedAt(hx,hz)| + 0.30` 用的 `bedAt` 就是 makePondBed 的碗形函数 ——
          它埋进的是**池底**，不是岸土。所以石矶/立峰/伴石的下半截全在水下
          （探针 `probe/refract-coverage.mjs` 实测下探：立峰 1.24m、石矶 0.89m、两伴石 0.81/0.31m）。
          漏打标记 = 透过水看，池中这块 4.5m 高的立峰在水面处被齐刷刷切断 ——
          贴图没错、状态全对、只有读像素看得出来（P2-5 复核时就是这么漏的）。
          代价：石体露出水面那一段也会进贴图（正交俯视分不出水线上下），是本方案固有取舍。 */
    /* ── 太湖石主峰·源选择（2026-10-14 试水 → 2026-10-30 翻默认）──
       **默认走程序化立峰**（makeTaihuHeroGeo，seed 11 一族）：省掉 boulder-hero.glb
       的 5.46MB 开园下载（第 0 周热修"主峰：默认用程序化太湖石，少下载 5.46MB"；
       两份预载清单已同步撤下，见 13-preload / sw.js / preload-manifest-sync 白名单）。
       · `?heroSrc=glb` 显式走 CC0 试水件 assets/boulder-hero.glb（Poly Haven boulder_01，
         66122 面 / 立姿 1.27×1.00×1.83m，选型见 research/cc0-scout/SHORTLIST.md #1）——
         按需懒加载（loadAssetOnce 自带 fetch），对比截图用，不吃全局随机。
       · 程序化分支就是当年那版原样（2026-10-14"一键回滚"的预案反过来用了）。 */
    const heroSrc = addHeroMain(hx, hz, sink, shoreR, t0);
    addHeroCompanions(hx, hz, bedAt);
    addHeroRootReeds(hx, hz);
    const { stele, sx, sz } = placeHeroStele(hx, hz);
    const nameTex = makeHeroSteleTexture();
    const { nameGeo, np, slab } = buildHeroSteleGeometry(nameTex);
    stele.add(slab);
    world.add(stele);
    if (heroSrc === 'proc') refillHeroViewpoint(hx, hz);
    console.log('[题名石刻] 云根 @ (' + sx.toFixed(2) + ', ' + sz.toFixed(2) + ')');
    /* P1-4 延迟装配补遗：VIEWPOINTS 初始化时立峰还没建，hero 机位当时只能用兜底参数 ——
       现在石已落地，按同一套「包围盒反算」把机位刷成精确构图（与同步装配时完全一致）。
       试水单（2026-10-14）：GLB 分支下主峰是**异步**进场的，回填封装成函数 —— proc 在
       heroStones 回调里同步调，GLB 在 loadAssetOnce 的 cb 里调（同一几何反算，一字不差）。 */
    fillSteleViewpoint(stele, nameGeo, np, slab);
    bootMark('立峰几何');
  } catch (err){
    console.warn('[特置立峰] 生成失败，已跳过：', err && err.message);
  }
}
