// 06l-orchard.js — 由 06i-trees.js 按职责整块搬出（纯搬家，逐字节未改）。
// 旱生乔木花卉：梅（三态：花·苞·凋）/ 桂 / 廊下兰草，以及果与花生长阶段的共享 uniform（installFruitStages / applyFruitStages）。
// 桃树骨架 makePeachTree 与挂灯/花苞/凋花清单、TREE_LANTERN_MAT/MATB、FRUIT_STAGE_ON 已于 2026-12-18 硬化批二十一搬去 06o-peach-tree.js；
// 梅与桂仍借那里的 makePeachTree（opts 开关控制），本文件 import 后原样转出（同一绑定），调用方零改动。本文件不含水生与芭蕉。
import { THREE } from '../vendor.js';
import { mulberry32, TAU } from './00-config.js';
import { MAT } from './01-materials.js';
import { mesh } from './03-factory.js';
/* ⚠️ 依赖方向必须走叶子模块：06-vegetation.js 门面会 import 本文件（经 06i-trees），
   若反过来从门面取几何工厂就成环，将来谁在顶层调用会 TDZ 白屏。2026-10-27 修正。 */
import { makePlumFlowerGeo, makeReedBladeGeo } from './06c-organs.js';
import { makePeachTree, treeLanternInsts, budMeshes, witheredMeshes, TREE_LANTERN_MAT, MATB, FRUIT_STAGE_ON } from './06o-peach-tree.js';
/* ↓ 这七个名字原是本文件顶层声明 / 桃树本体，随 makePeachTree 一起搬去 06o-peach-tree.js；先 import 再 export 列表，对外仍是同一绑定。 */
export { makePeachTree, treeLanternInsts, budMeshes, witheredMeshes, TREE_LANTERN_MAT, MATB, FRUIT_STAGE_ON };

/* ══ 果与花的"生长阶段"（2026-12-13 polish21 · 老黄："桃树发芽 — 桃花 — 青桃 — 熟桃，梅花的过程演变"）══
   花历曲线（12g）只给"有没有 / 有多少"；这里再给三条**标量**，让同一批实例在一年里**长**出来：
     · 桃花开放度 peachBloomOpen：花期前段是花苞（缩到 ~0.2、色深胭脂），盛开 = 1，谢花时收小；
     · 桃果 peachFruitSize / peachFruitRipe：4 下坐果、青果渐大、7 月转红晕；
     · 青梅 plumFruitSize / plumFruitRipe：4 中坐果、6 月入梅转黄。
   做法：onBeforeCompile 注入共享材质（不能克隆：12f 的存在性表按材质同一性认领），uniform 每帧由
   12f applyPresence 调 applyFruitStages(p) 写入。四季代表日的取值都是 1（夏桃 = 熟、春花 = 盛开）
   ⇒ 默认四季画面逐像素不变；**只有**拨到中间日子（光阴流转 / 节令 / API doy）时才看得到阶段。
   ⚠️ 链式包装既有 onBeforeCompile（12f installSnow 也会包这几份材质，先后不论都要串得上）。
   ⚠️ ?fruitstage=0：不注入、不建青梅（逃生口）。 */
export const FRUIT_STAGE = {
  peachSize: { value: 1 }, peachRipe: { value: 1 }, bloomOpen: { value: 1 },
  plumSize: { value: 1 }, plumRipe: { value: 1 },
};
function stageInject(m, tag, vtx, frag, unis){
  if (!m || m.userData.fruitStage) return;
  m.userData.fruitStage = tag;
  const prevCB = m.onBeforeCompile, prevKey = m.customProgramCacheKey;
  m.onBeforeCompile = function (sh, r){
    if (prevCB) prevCB.call(this, sh, r);
    let decl = '';
    for (const k in unis){ sh.uniforms[k] = unis[k]; decl += 'uniform float ' + k + ';\n'; }
    sh.vertexShader = decl + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n' + vtx);
    sh.fragmentShader = decl + sh.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\n' + frag);
  };
  m.customProgramCacheKey = function (){ return (prevKey ? prevKey.call(this) : '') + '|fs:' + tag; };
  m.needsUpdate = true;
}
export function installFruitStages(){
  if (!FRUIT_STAGE_ON) return false;
  const F = FRUIT_STAGE;
  /* 桃果：以果自身为原点缩放（transformed 是实例局部坐标）；青 → 红晕按实例色插值，青色带一点明暗随实例色走。 */
  stageInject(MAT.peachFruit, 'peach', 'transformed *= uFsSize;',
    'float _fl = dot(diffuseColor.rgb, vec3(0.299, 0.587, 0.114));\n' +
    'vec3 _fg = vec3(0.50, 0.66, 0.30) * (0.75 + 0.45 * _fl);\n' +
    'diffuseColor.rgb = mix(_fg, diffuseColor.rgb, uFsRipe);',
    { uFsSize: F.peachSize, uFsRipe: F.peachRipe });
  stageInject(MAT.plumFruit, 'plum', 'transformed *= uFsSize;',
    'float _fl = dot(diffuseColor.rgb, vec3(0.299, 0.587, 0.114));\n' +
    'vec3 _fg = vec3(0.56, 0.74, 0.26) * (0.85 + 0.35 * _fl);\n' +
    'diffuseColor.rgb = mix(_fg, diffuseColor.rgb, uFsRipe);',
    { uFsSize: F.plumSize, uFsRipe: F.plumRipe });
  /* 桃花：花苞小而色深（胭脂），开放后回到原色；开放度 1 时乘子恰为 1 ⇒ 盛花画面逐位不变。 */
  stageInject(MAT.peachBlossom, 'bloom', 'transformed *= uFsOpen;',
    'diffuseColor.rgb *= mix(vec3(0.95, 0.46, 0.60), vec3(1.0), smoothstep(0.3, 0.95, uFsOpen));',
    { uFsOpen: F.bloomOpen });
  return true;
}
installFruitStages();
const _fsv = (v, d) => (Number.isFinite(v) ? Math.max(0, Math.min(1, v)) : d);
/** 每帧由 12f applyPresence 调：把参数集里的三组阶段量写进 uniform（缺省 = 1，旧画面）。 */
export function applyFruitStages(p){
  if (!FRUIT_STAGE_ON || !p) return;
  const F = FRUIT_STAGE;
  F.peachSize.value = Math.max(0.05, _fsv(p.peachFruitSize, 1));
  F.peachRipe.value = _fsv(p.peachFruitRipe, 1);
  F.bloomOpen.value = Math.max(0.05, _fsv(p.peachBloomOpen, 1));
  F.plumSize.value = Math.max(0.05, _fsv(p.plumFruitSize, 1));
  F.plumRipe.value = _fsv(p.plumFruitRipe, 1);
}

/* ══ 梅（2026-10-06 · 老黄："院内布景是否也讲究梅兰竹菊…在院子里加两株梅花，一株腊梅一株红梅，
      给冬天增加一点色彩，特别是'银装素裹'的场景下就会显得非常有生机"）═════════════════
   做法：**借桃的骨架、换花**。梅与桃是蔷薇科同族小乔木，都是"先花后叶、花缀满枝"，
   低分叉杯状骨架 + 花沿小枝簇生这套形制完全通用；差别只在花色、花期与"不挂果"。
   ⇒ 调用 makePeachTree 并传 opts：
      · blossomMat = MAT.plumBlossomRed / plumBlossomYellow（红梅 / 腊梅）；
      · flowerN 2000（梅比桃疏，"疏影横斜"，太满读成桃）；
      · 花色区间偏"单色深浅"而不是桃那种粉白渐变（红梅=胭脂→水红，腊梅=蜡黄→浅黄）；
      · noFruit = true（不挂桃、不撒桃瓣）。
   花期由季节通道 plumBlossomShow 控制（冬 1.0 / 春 0.55 / 秋 0.15 / 夏 0）——
   ⚠️ 冬 1.0 是这条需求的全部意义：**"银装素裹"里唯一的彩色**。
   ⚠️ 梅的骨相（主干/主枝/小枝）照旧进 mergeStatics（冬天叶落也不消失 ⇒ "疏影横斜"的枝条在）。
   位置由调用方给（见 08-assemble 的梅树落点，那里有射线实测的说明）。 */
export function makePlumTree(x, z, scale = 1, baseY = 0, kind = 'red'){
  const red = kind !== 'yellow';
  return makePeachTree(x, z, scale, baseY, {
    noFruit: true,
    blossomMat: red ? MAT.plumBlossomRed : MAT.plumBlossomYellow,
    /* ⚠️ 花型换掉（老黄："红梅的花型也不对"）：用 makePlumFlowerGeo ——
       大而平展的五瓣 + 明显花蕊（桃是深碗小瓣，两者远看不再是一回事）。 */
    flowerGeo: makePlumFlowerGeo(),
    /* ⚠️⚠️ 朵数沿革：5000 → 1200 → 800 → 1500 → 700 → **320**（2026-10-08 第三轮收口）。
       前几轮都在"加朵数"，老黄 2026-10-08 指出真问题是**形态**："梅花开出来紫藤这种花的效果，
       现实中的梅花不是这种密集型开放…把枝条数量和分叉再增加，每条枝条和分叉上的花苞和花朵
       如截图所示"。
       量出来的硬约束（两轮实测）：本项目单朵花是**夸张尺寸**。要让"花-枝比例"像真实梅
       （参考图：覆盖率约三成、花间有裸枝），在 2.7m 冠幅上只需 ~200~350 朵；
       朵数一多，花必然互相叠（700 朵时冠心仍连成红块、1420/1500 朵时最近邻只有 0.19 倍花径）。
       ⇒ 取 **320 朵**（≈ 冠部投影三成覆盖 ⇒ 疏枝点花）+ **枝条网络 1700+ 根**
         （繁茂感来自枝，不来自花量）+ **远处按距离放大 2.6 倍**保住"看得见花色"。
       ⚠️ 这个数只吃本函数的**私有流**（rr2/R2/i2）—— `makePeachTree` 函数体内**零**全局
         `rr()/rnd()/Math.random`（已核）⇒ 改朵数**不会**动全园布局；但它会改这株梅的实例条数
         ⇒ layout-fingerprint 需要**重出基线**（这是有意的布局变更，不是漂）。 */
    /* ⚠️ 朵数（2026-10-09 四轮 · 实测驱动）：上一版 800 簇心 ÷ 约 700 根枝 = **1.1 簇/枝**，
       而参考图的节距是 1~1.5 花径（0.10~0.15m）、一根 0.3~0.6m 的枝上应落 2~5 簇 ——
       多模态看整树图判读"花聚成中间一个球、外围长枝秃"（实测花确实都在枝上：平均离枝
       3.0cm、只有 4.4% 超 5cm ⇒ 不是位置 bug，是**每枝簇数太少**）。
       ⇒ 翻到 **1600**（≈2.3 簇/枝）。腾预算的手段是**精简花几何**（见三个 makeXxxGeo：
       单朵 162→62 tri、单苞 724→约 340 tri）⇒ 朵数翻倍而总三角形几乎不变。
       ⚠️ 这个数只吃本函数的**私有流**（rr2/R2/i2）—— `makePeachTree` 函数体内**零**全局
         `rr()/rnd()/Math.random`（已核）⇒ 改朵数**不会**动全园布局；但它会改这株梅的实例条数
         ⇒ layout-fingerprint 需要**重出基线**（这是有意的布局变更，不是漂）。 */
    flowerN: 1600,
    /* ⚠️ 树形与桃**反着调**（老黄："远看会觉得就是同一种树，这个肯定不对"）：
       桃 = 矮胖圆球（H≈4.2、冠幅 1.25H、叶满）；梅 = 高挑疏朗（H×1.35、冠幅 **0.85H**、
       叶量 **0.65**）⇒ 梅的暗色枝干骨架露出来，正是"疏影横斜"，远看轮廓也完全不同。
       ⚠️ twigMul / subTwig（2026-10-08）：梅要**更多枝条与分叉**承载"每条枝上点几朵花"，
       否则花只能堆在少数枝上、读成紫藤。桃不传这两个键 ⇒ 桃树逐字不变。 */
    heightMul: 1.35, canopyMul: 0.85, branchMul: 1.30, leafMul: 0.65,
    twigMul: 2.2, subTwig: true, longTwig: true, flowerOutwardOnly: true,
    /* ── 三种状态的比例（2026-10-08 老黄："总归有 60% 左右的花、30% 左右的苞（嫩黄色）、
          还有 10% 左右是开始凋谢的花（花苞枯黄），按这个比例来重新修改两株梅花的造型"）──
       槽位总数仍 320（`flowerN`）：30% 分给花苞（独立几何/材质），其余 70% 里再切 1/7
       （= 全树 10%）做凋谢。⇒ 实际 60% 盛开 / 30% 花苞 / 10% 凋谢。 */
    budFrac: 0.30, witherFrac: 0.10, budMat: MAT.plumBud, blossomCluster: true,
    /* 凋谢色（每株一色）：腊梅的枯花是**枯黄**、红梅的枯花是**枯褐红** ——
       都往"褪色发暗"那一头压，与盛开的花一眼分得开。
       ⚠️ 腊梅这头跟着"调黄"一起走：0xA8842E（偏褐金）→ 0xBBA52E（枯黄偏绿）。 */
    witherColor: new THREE.Color(red ? 0x8A5238 : 0xBBA52E),
    /* 干/枝与叶也各换一份材质：梅的树皮更冷更暗（灰褐），叶更墨绿 —— 远看的整体色调就分开了。 */
    trunkMat: MAT.plumTrunk, leafMat: MAT.plumLeaf,
    greenFruit: red,                       // 青梅只挂红梅（polish21；腊梅是蜡梅科，不结梅子）
    /* 花色（老黄三连："腊梅是淡黄色到黄色"、"再黄一些，感觉有点偏金色"、
       2026-10-09 三轮："腊梅花黄色还是不够正，颜色再调得蜡黄"）：
       红梅 = 暖胭脂 → 正红（压掉蓝通道，避免"紫红/暗粉"）；
       腊梅 = **蜡黄**（蜂蜡那种略带暖调、饱和的黄）：浅端 0xFFF8C8（近白奶油 → 就是
       "花苞看起来偏白"的根源之一）换成 **0xFFE566**、深端 0xFFDD22 → **0xE0A800**
       （更沉、更"蜡"；纯 0xFFDD22 偏亮偏薄，在雪地里读作淡黄）。
       冬季预设会降饱和 0.70 + 冷色调 ⇒ 底色必须比目标色更饱和一档。 */
    blossomA: new THREE.Color(red ? 0xFF7A6E : 0xFFE566),
    blossomB: new THREE.Color(red ? 0xDC1220 : 0xE0A800),
  });
}

/* ══ 桂花（2026-11-23 · 批次 #19）═══════════════════════════════════════════
   补上物候层的空转：12g 的 osmanthus 花期早就算好了（9 月下~10 月中），
   注释写着"园中暂无桂树：数据先行" —— 现在让数据有树可驱动。
   复用 makePeachTree 的整套骨架（主干/主枝/梢枝/叶/花簇都在里面参数化好了），
   只换这一组参数：桂花是**常绿**小乔木、冠密、花小米黄簇生叶腋。
   ⚠️ 与梅的区别（与梅"反着调"同理，别让三种树远看一样）：
      · 梅 = 高挑疏朗（heightMul 1.35 / canopyMul 0.85 / leafMul 0.65）—— 露骨架；
      · 桂 = 中高**密冠**（heightMul 1.05 / canopyMul 1.02 / leafMul 1.25）—— 藏骨架，
        这正是"常绿树远看是一团"的样子，也把桂花的小花衬托出来；
      · 花量 900（梅 1600）：桂花是"叶腋碎金"，不是"满树繁花"；
      · 无花苞/凋谢两态（桂花一开就是小簇，没有梅那种"含苞→盛开→凋谢"的观赏节奏）。
   ⚠️ 花色：金桂 0xF2B33C → 0xD98E15（米黄到金），比腊梅（0xFFE566/0xE0A800）更深更橙
      —— 两者花期不重叠（腊梅冬、桂花秋），但仍拉开色相避免"两株黄树"。 */
export function makeOsmanthusTree(x, z, scale = 1, baseY = 0){
  return makePeachTree(x, z, scale, baseY, {
    noFruit: true,
    blossomMat: MAT.osmanthusFlower,        // 独立材质（不能复用 plomYellowBlossom：那是腊梅的通道）
    flowerGeo: makePlumFlowerGeo(),         // 复用梅的五瓣几何（3m 外同量级可读）
    flowerN: 900,                           // 叶腋碎金，不是满树繁花（梅 1600）
    /* 树形：中高、密冠、叶足 —— 常绿树"远看一团"的轮廓 */
    heightMul: 1.05, canopyMul: 1.02, branchMul: 1.0, leafMul: 1.25,
    twigMul: 1.4, subTwig: true, blossomCluster: true,
    budFrac: 0, witherFrac: 0,              // 无苞/无凋谢态（见上注释）
    trunkMat: MAT.osmanthusTrunk, leafMat: MAT.osmanthusLeaf,
    /* 花色：金桂（深秋开时是暖金，不是淡黄） */
    blossomA: new THREE.Color(0xF2B33C),
    blossomB: new THREE.Color(0xD98E15),
  });
}

/* ══ 廊下兰草（2026-10-06 · 老黄："在廊下补一小丛兰草（或盆栽兰）"）═════════════════════
   凑"梅兰竹菊"的最后一笔。取"**盆栽兰**"（廊下本来就有缸/盆一类陈设，最省事也最不出错）：
     · 花盆：两级陶盆 + 口沿圈（深陶色）；
     · 叶：复用 `makeReedBladeGeo()` —— 它本来就是"根部直立、梢部外弯"的弧叶，正是兰叶的形；
       9 片绕心放射，朝向/长度/倾角全部吃**本函数私有流**（不动全局 rnd/rr，铁律 1）；
     · 花葶：3 根细杆挑出盆沿、顶端各 2~3 朵米黄小花（远看就是"兰开花了"）。
   开销：1 个 InstancedMesh（叶）+ 一小组普通 Mesh，只多一次提交级别的成本。
   ⚠️ 落点高度必须由调用方按**实测地表**给（见 08 的注释）：廊下是台基/铺装，不是地形，
     用 groundHeight 会把盆陷进台基里。 */
export function makeOrchidPot(x, z, baseY = 0){
  const g = new THREE.Group();
  g.position.set(x, baseY, z);
  const R3 = mulberry32(((Math.round(x * 1000) * 2654435761) ^ (Math.round(z * 1000) * 40503)) >>> 0);
  const potLow = mesh(new THREE.CylinderGeometry(0.115, 0.095, 0.075, 12), MAT.stoneDark, { name:'orchidPotLow', cast:true });
  potLow.position.y = 0.0375; g.add(potLow);
  const potUp  = mesh(new THREE.CylinderGeometry(0.135, 0.115, 0.085, 12), MAT.stoneDark, { name:'orchidPotUp', cast:true });
  potUp.position.y = 0.1175; g.add(potUp);
  const potRim = mesh(new THREE.CylinderGeometry(0.146, 0.140, 0.022, 12), MAT.stoneDark, { name:'orchidPotRim', cast:true });
  potRim.position.y = 0.168; g.add(potRim);
  const leafGeo = makeReedBladeGeo(0.52);
  const leaves = new THREE.InstancedMesh(leafGeo, MAT.reed, 9);
  const lq = new THREE.Quaternion(), lq2 = new THREE.Quaternion(), lp = new THREE.Vector3(),
        ls = new THREE.Vector3(), lm = new THREE.Matrix4(), AY = new THREE.Vector3(0, 1, 0), AX = new THREE.Vector3(1, 0, 0);
  for (let i = 0; i < 9; i++){
    const a = (i / 9) * TAU + R3() * 0.5;
    const lean = 0.20 + R3() * 0.22;
    lp.set(Math.cos(a) * 0.05, 0.155, Math.sin(a) * 0.05);
    lq.setFromAxisAngle(AY, -a);
    lq2.setFromAxisAngle(AX, lean);
    lq.multiply(lq2);
    ls.setScalar(0.85 + R3() * 0.5);
    lm.compose(lp, lq, ls); leaves.setMatrixAt(i, lm);
  }
  leaves.instanceMatrix.needsUpdate = true;
  leaves.castShadow = false; leaves.receiveShadow = true;
  g.add(leaves);
  /* 花葶复用腊梅的米黄瓣材质（同为淡黄小花，省一份材质；它已在 SEASON_PRESENCE 里，
     冬天 plumBlossomShow=1 时兰也在开 —— 与兰的花期（冬春）正好一致）。 */
  for (let k = 0; k < 3; k++){
    const a = 0.7 + k * 2.1 + R3() * 0.4, lean = 0.16 + R3() * 0.18, h = 0.44 + R3() * 0.16;
    const stem = mesh(new THREE.CylinderGeometry(0.006, 0.009, h, 5), MAT.reed, { name:'orchidStem', cast:false });
    stem.position.set(Math.cos(a) * 0.05, 0.16 + h / 2, Math.sin(a) * 0.05);
    stem.rotation.set(lean * Math.sin(a), 0, -lean * Math.cos(a));
    g.add(stem);
    for (let j = 0; j < 3; j++){
      const f = mesh(new THREE.SphereGeometry(0.022, 7, 6), MAT.plumBlossomYellow, { name:'orchidFlower', cast:false });
      f.position.set(stem.position.x * (1 + j * 0.5), 0.16 + h * (0.72 + j * 0.12), stem.position.z * (1 + j * 0.5));
      g.add(f);
    }
  }
  return g;
}

/* 芭蕉果串（重建）：真实香蕉束 —— 冠部斜出的粗果轴 + 5 圈"把"（hand），每圈一圈
   新月形蕉指（指根朝上、凹面内扣贴轴、五棱截面），束末一颗紫红花苞。
   旧版是"8 根直柱子围一根芯"—— 与真实果串毫无关系（用户原话："香蕉长什么样你比我更清楚"）。
   蕉指 = 圆环弧管 InstancedMesh + instanceColor 青→黄（上圈更熟下圈更生）。 */
