// 16h-actor-load.js — 2026-12-18 硬化批二十九：自 16-actors.js 原样搬出（逐行原文，声明行只补 `export ` 前缀，函数体逐字节未改）。
// 内容：GLB 人物装载 `loadActor(def)`（256 行；createGLTFLoaderWithDecoders 载入 → 归一/居中/落地 → 材质染衣/滚边/夫人首饰/马夫号衣 →
//   腕骨基准滚转/绑腿/裙骨/髋高/步幅反解 → 建演员记录并 push 进 ACTORS → 贴地软影/品茶/刷马/卷轴/草料道具 → settleActor 落位收尾）
//   ＋ 骨架左右侧表 `SIDES`（1 行；16-actors 的 `_BN` IIFE 与 advance、本模块 loadActor 共用同一只读数组）。
// 依赖：THREE（vendor）、scene/renderer（02-scene）、groundHeight（05-water）、markCasterBoxDirty（09-lights）、HOOKS（00-config）、createGLTFLoaderWithDecoders（06e-assets）、
//   道具与捏形（16a-actor-props）、材质/服色/落位收尾（16d-actor-finish）、共享基座 ACTORS/STEP_LEN/det（16g-actor-swing）。
//   不 import 16-actors（依赖方向单向不成环）；ACTORS 是 16g 的同一数组引用（push 原地追加），_built/_seatedBuilt 仍留 16-actors。
import { THREE } from '../vendor.js';
import { scene, renderer } from './02-scene.js';
import { groundHeight } from './05-water.js';
import { markCasterBoxDirty } from './09-lights.js';
import { HOOKS } from './00-config.js';
import { createGLTFLoaderWithDecoders } from './06e-assets.js';
import { makeTeaCup, makeBrush, makeScroll, SCROLL, makeHayHandful, preshapeActor } from './16a-actor-props.js';
import { hideProcedural, getActorBlobMat, getLegWrapMat, GLB_SILK_ON, GLB_SILK_SKIP, silkifyGlbMaterial, addGlbSilkMask, dyeMaterial, liveryMaterial, markLiverySkin, makeGroomBelt, tintMaterial, addMadamFinery, settleActor, repairLaborerSkin } from './16d-actor-finish.js';
import { ACTORS, STEP_LEN, det } from './16g-actor-swing.js';

export const SIDES = ['Left', 'Right'];

function prepareActorSkeleton(def, inner, holder){
      /* 归一：按包围盒高缩到 def.height，水平居中，脚底 y=0 */
      let bb = new THREE.Box3().setFromObject(inner);
      const sz = bb.getSize(new THREE.Vector3());
      const sc = def.height / Math.max(1e-6, sz.y);
      inner.scale.setScalar(sc);
      inner.updateMatrixWorld(true);
      bb = new THREE.Box3().setFromObject(inner);
      inner.position.set(
        -(bb.min.x + bb.max.x) / 2,
        -bb.min.y,
        -(bb.min.z + bb.max.z) / 2,
      );
      holder.position.set(def.spot.x, (def.fixedY && def.spot.y !== undefined) ? def.spot.y : groundHeight(def.spot.x, def.spot.z), def.spot.z);
      holder.rotation.y = def.spot.yaw;

      inner.traverse((o) => {
        if (!o.isMesh) return;
        o.castShadow = true;
        o.receiveShadow = true;
        o.frustumCulled = false;
        o.userData.noMerge = true;         // 不进 mergeStatics
        if (GLB_SILK_ON && !GLB_SILK_SKIP.has(def.id)){
          o.material = Array.isArray(o.material) ? o.material.map(silkifyGlbMaterial) : silkifyGlbMaterial(o.material);
        }
        if (Array.isArray(o.material)) o.material.forEach(m => { tintMaterial(m, def.tint); dyeMaterial(m, def.dye, def.layerRange); addGlbSilkMask(m); });
        else { tintMaterial(o.material, def.tint); dyeMaterial(o.material, def.dye, def.layerRange); addGlbSilkMask(o.material); }
      });

      const bones = {};
      inner.traverse((o) => { if (o.isBone) bones[o.name] = o; });
      /* ?finery=0 逃生口：去掉夫人金簪/胸花（2026-12-14） */
      if (def.id === 'madam' && !(typeof location !== 'undefined' && /[?&]finery=0\b/.test(location.search || ''))) addMadamFinery(holder, bones);
      if (def.id === 'laborer' || def.id === 'groom'){
        holder.updateMatrixWorld(true);
        repairLaborerSkin(inner);
      }
      const base = {};
      for (const n of ['Hips', 'Spine', 'Chest', 'UpperChest', 'Neck', 'Head',
                       'LeftUpperArm', 'RightUpperArm', 'LeftLowerArm', 'RightLowerArm',
                       'LeftUpperLeg', 'RightUpperLeg', 'LeftLowerLeg', 'RightLowerLeg',
                       'LeftFoot', 'RightFoot',
                       /* 腕与指（抚琴用）：腕骨三轴 + 指节 + 拇指三节。
                          ⚠️ 骨骼不在 base 表里 ⇒ set() 会**静默返回**、画面一动不动
                          （拇指这三节就踩过：探针扫了四档，读数一模一样）。
                          这套骨架只有 食指/中指/拇指 三根，无名指与小指是刚性网格，
                          收不拢 ⇒ 只能靠腕骨滚转 + 拇指内收把整只手读成"收拢"。 */
                       'LeftHand', 'RightHand',
                       'LeftIndexProximal', 'LeftIndexIntermediate', 'LeftMiddleProximal', 'LeftMiddleIntermediate',
                       'RightIndexProximal', 'RightIndexIntermediate', 'RightMiddleProximal', 'RightMiddleIntermediate',
                       'LeftThumbProximal', 'LeftThumbIntermediate', 'LeftThumbDistal',
                       'RightThumbProximal', 'RightThumbIntermediate', 'RightThumbDistal',
                       'Skirt0', 'Skirt1', 'Skirt2', 'Skirt3', 'Skirt4', 'Skirt5',
                       'Skirt0a', 'Skirt1a', 'Skirt2a', 'Skirt3a', 'Skirt4a', 'Skirt5a',
                       'Skirt0b', 'Skirt1b', 'Skirt2b', 'Skirt3b', 'Skirt4b', 'Skirt5b']){
        if (bones[n]) base[n] = bones[n].quaternion.clone();
      }

      /* ── 腕骨基准滚转（2026-10-27 老黄："所有人的手部都是'接反了'"）──────────
         A 姿势的绑定位是**掌心朝下**；垂手只把上臂绕 X 转下来，手掌跟着转过 90°，
         掌心就变成**朝后**（实测 laborer：左掌法线 (-0.7,+0.7,+0.1)），这就是
         "手接反了"。这套骨架没有前臂旋前骨，只能在**腕骨基准**上补一圈绕前臂轴的
         滚转（手骨是下臂的子骨，premultiply 在父空间里 = 绕下臂长轴自转，腕心不动）：
         左 −90°、右 +90° ⇒ 掌心朝大腿（左右各自反号，不是镜像一个数）。
         ⚠️ 基准改在这里而不是各姿势里：身份手（马夫/书童）与所有反解手位共用同一圈，
             否则每加一个动作就要再补一次。 */
      const HAND_ROLL = { Left: -Math.PI / 2, Right: Math.PI / 2 };
      for (const sd of SIDES){
        const n = sd + 'Hand';
        if (!base[n]) continue;
        base[n].premultiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), HAND_ROLL[sd]));
      }

  return { bones, base };
}

function registerActorRuntime(def, holder, bones, base){
      const r = def.route;
      holder.updateMatrixWorld(true);
      /* ── 绑腿（2026-10-27）───────────────────────────────────────────────
         老黄："右脚始终感觉有个拖影"。放大出图（outputs/_diag/pose-qa/guest-feet.png）
         看到的是**一条肉色的小腿**：长袍下摆是一道开衩，迈步到最前时小腿从衩口探出来，
         而生成件的小腿是**裸皮肤**，于是每走一步都有一块浅色跟着那只脚 —— 就是"拖影"。
         做法：给两条小腿各套一段深色圆柱（绑腿/裤脚，明代足夫常见），挂在**小腿骨**上，
         跟着腿走，走到裙摆外也只露出深色布，不再是肉色。
         ⚠️ 半径/长度要按骨骼的**世界缩放**折算回骨骼局部单位（生成件经过归一化缩放），
            否则不同身高的角色绑腿粗细会跟着变。 */
      const wrapMat = getLegWrapMat();
      /* 只给**有裙骨的长袍角色**加：短打角色（马夫/书童）本来就穿着长裤，
         再套一层深色绑腿反而会在裤脚外多出一截。 */
      if (bones.Skirt0 || bones.Skirt0a){
        for (const side of ['Left','Right']){
          const knee = bones[side + 'LowerLeg'], ankle = bones[side + 'Foot'];
          if (!knee || !ankle) continue;
          const kw = knee.getWorldPosition(new THREE.Vector3());
          const aw = ankle.getWorldPosition(new THREE.Vector3());
          const span = aw.clone().sub(kw);
          const len = span.length();
          if (!(len > 0.08)) continue;
          const ws = Math.max(1e-4, knee.getWorldScale(new THREE.Vector3()).x);
          const geo = new THREE.CylinderGeometry(0.075 / ws, 0.058 / ws, (len * 0.92) / ws, 10, 1, true);
          const eq = new THREE.Quaternion();
          knee.getWorldQuaternion(eq).invert();
          const dir = span.clone().normalize().applyQuaternion(eq);       // 骨局部里的"膝→踝"
          const mid = kw.clone().addScaledVector(span, 0.48);
          knee.worldToLocal(mid);
          const wrap = new THREE.Mesh(geo, wrapMat);
          wrap.position.copy(mid);
          wrap.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
          wrap.castShadow = false;                 // 小件，投影贡献≈0；进投射物集合只会撑大阴影盒
          wrap.receiveShadow = true;
          wrap.userData.noMerge = true;
          knee.add(wrap);
        }
      }
      /* 裙骨（有空才收集）：把"世界横向轴"换算到每根骨的局部系一次存好。
         6 根裙骨是绕身体一圈的，直接用局部 X 转会让每片往各自的方向翻；
         用同一根世界横向轴（人物正面 +Z ⇒ 横向 = X）才是"裙摆随走动前后摆"。 */
      const skirt = [];
      for (let i = 0; i < 6; i++){
        const namA = bones['Skirt' + i + 'a'] ? 'Skirt' + i + 'a' : 'Skirt' + i;
        const namB = bones['Skirt' + i + 'b'] ? 'Skirt' + i + 'b' : null;
        const bA = bones[namA];
        if (!bA) continue;
        const qw = new THREE.Quaternion();
        bA.getWorldQuaternion(qw);
        const axis = new THREE.Vector3(1, 0, 0).applyQuaternion(qw.invert()).normalize();
        skirt.push({ a: namA, b: namB, axis, ang: (i * Math.PI) / 3 });
      }
      if (skirt.length) console.log('[actor] ' + def.id + ' 裙骨 x' + skirt.length);
      /* 坐姿要把**髋骨**往下移（不是 holder：holder 原点在地面），所以先记下骨局部系的'下' */
      const hipsBone2 = bones['Hips'];
      const hipsDown = new THREE.Vector3(0, -1, 0);
      if (hipsBone2){
        const qh = new THREE.Quaternion();
        hipsBone2.getWorldQuaternion(qh);
        hipsDown.applyQuaternion(qh.invert()).normalize();
      }
      const hipsRest = hipsBone2 ? hipsBone2.position.clone() : null;
      /* 落点高度：能给的就在 spot 里显式给（月台/台基是浮在地形上的独立网格，
         groundHeight 会让人整个沉进去）；不给才算地形。floorRay 的条目随后还会
         用射线把它校正到真实命中的面。 */
      const gy0 = def.spot.y !== undefined ? def.spot.y : groundHeight(def.spot.x, def.spot.z);
      let hipH = def.height * 0.52;
      const hipsBone = bones['Hips'];
      if (hipsBone){
        const p = new THREE.Vector3();
        hipsBone.getWorldPosition(p);
        hipH = Math.max(0.35, p.y - gy0);
      }
      /* 步幅：默认 STEP_LEN(0.42)；个别角色可覆盖（def.stepLen）。
         ⚠️ 2026-10-25 老黄："客人走在石板路上的时候…脚跑在身体前面"——实测客人的脚在
         身体前后各摆 0.20m，是 0.42 步幅 + 长袍遮腿造成的"脚先到"。把客人的步幅收到
         0.34（脚跟摆动随之变 0.34），步频相应快一点，读起来才是"小步走"。
         amp 与相位必须用**同一个步幅**，否则脚要么拖地要么滑步。 */
      const SL = def.stepLen || STEP_LEN;
      const amp = Math.min(0.34, Math.max(0.14, Math.asin(Math.min(0.6, SL / (2 * hipH)))));
      /* 双脚张开时髋应下沉的量（倒摆几何）：支撑腿与竖直夹 amp 时，髋比竖直腿低 hipH·(1−cos amp）。 */
      const legDrop = hipH * (1 - Math.cos(amp));
      ACTORS.push({
        def, holder, bones, base, phase: def.idle.phase, amp, legDrop, skirt,
        pos: { x: def.spot.x, z: def.spot.z },
        y: gy0,
        yaw: def.spot.yaw,
        target: r ? 1 : 0, waitT: r ? 2.0 : 0,        // 首帧先站 2s 再起步
        /* awaitGuest：先按住不动，由迎客导演层（VISIT）放行 —— 主人不该一开局就
           自己走到门口等两分钟。 */
        walkOff: !!def.awaitGuest,
        step: 0, moveW: 0, moved: 0, stopN: 0,
        hopT: 0, hopDur: 0.62, hopN: 0, hopWait: def.idle.hopEvery ? 3 + det(def.idle.phase) * 6 : 0,
        floorY: null, floorTries: 0, sampleT: 0, floorDone: false,   // 只有 floorRay 的才会去点
        seatY: undefined,        // 入座时脚底钉住的堂内地坪（见 seatOne / gy）
        kneelW: 0, kneelTarget: def.pose === 'kneel' ? 1 : 0,
        sitW: 0, sitTarget: def.pose === 'sit' ? 1 : 0,
        placeT: 0, placeN: 0, placeWait: 1.5 + det(def.idle.phase) * 4,
        teaT: 0, teaN: 0, teaWait: 1.5 + det(def.idle.phase) * 6, sipW: 0, cup: null,
        brushT: 0, brushN: 0, brushWait: 2.5 + det(def.idle.phase + 2.3) * 5, brushW: 0, brush: null,
        /* 马夫杂役状态机（只有 def.chores 的 groom 会推进；其余人恒为 'idle'） */
        chore: 'idle', choreT: 5 + det(def.idle.phase + 1.7) * 6, hayHeld: false, grabT: 0, grabW: 0,
        scrollT: 0, scrollN: 0, scrollPhase: 0, scrollW: 0, scroll: null,
        scrollHold: SCROLL.hold[0] + (SCROLL.hold[1] - SCROLL.hold[0]) * det(def.idle.phase + 4.1),
        hay: null,
        hipsDown, hipsRest,
        /* 2026-10-23 马车版到访：ride = 现在被"车"载着（每帧由导演层写 pos/y/yaw）；
           trip = 上车/下车的一段过渡（从 A 平滑到 B，不含物理）；
           coachW = 车夫握缰权重、tieW = 系马抬手权重（都只动肘/腕，守腰带约束）。 */
        ride: null, trip: null, coachW: 0, tieW: 0, tieTarget: false,
      });
  return { hipH, amp };
}

export function loadActor(def){
  const loader = createGLTFLoaderWithDecoders();
  loader.load(def.url,
    (gltf) => {
      const inner = gltf.scene;
      const holder = new THREE.Group();
      holder.name = 'actor_' + def.id;
      holder.add(inner);

      const { bones, base } = prepareActorSkeleton(def, inner, holder);
      scene.add(holder);
      if (def.hideUntilVisit) holder.visible = false;   // 条件不满足时不出现（到访导演层开演时打开）
      hideProcedural(def.hidePose, def.spot);
      /* 步幅 ↔ 步长对账：脚摆过的弧长必须等于推进的距离，否则就是"滑步"。
         半径取 Hips 到地面的高度（≈ 髋到踝 + 鞋底），由实测骨骼位置算，
         不写死 —— 文士 1.72 与仕女 1.63 的髋高差 6cm，共用一套振幅就会一个滑一个蹭。 */
      const { hipH, amp } = registerActorRuntime(def, holder, bones, base);
      /* 品茶：盏挂在 holder 上（不挂手骨，理由见 TEA_ARM 注释） */
      const aNew = preshapeActor(ACTORS[ACTORS.length - 1]);   // 后长的键一次铺齐 ⇒ 全员同一隐藏类（见 16a ACTOR_LATE_KEYS）
      if (def.idle.tea) aNew.cup = makeTeaCup(holder);
      if (def.idle.brush) aNew.brush = makeBrush(holder);
      if (def.idle.scroll) aNew.scroll = makeScroll(holder);
      if (def.idle.hay) aNew.hay = makeHayHandful(holder);
      /* ── 贴地软影 + 走动时不投影（2026-10-27）────────────────────────────
         老黄："右脚始终感觉有个拖影"。取证（截图取样）：那块灰影比铺地**暗**
         （86,91,83 vs 109,116,104/138,144,134）⇒ 是影子，不是腿/衣摆。
         根因：阴影图是"只渲一次"的静态图（09-lights 的 shadowMap.autoUpdate=false），
         人一走，影子就留在原地 —— 每走一步都有一块影子拖在脚后。
         规矩与马厩的马同一套：**走动期间不投影、改用贴地软影；停下再烘一次**。
         切换只在"开始走/刚停下"各烘一次（整场景 shadow pass 很贵，不能每帧）。 */
      const blobMat = getActorBlobMat();
      /* ⚠️ 2026-10-27 二次收小（老黄："人物移动时脚底还是有拖影，感觉像穿了雪橇"）：
         0.72×0.52 在低机位下就是一整块深色椭圆，长袍一盖只剩这块"板"。
         改成 0.44×0.30、透明度 0.18 —— 只当"接触暗部"，不再读成影子/雪橇。 */
      const blob = new THREE.Mesh(new THREE.PlaneGeometry(0.44, 0.30), blobMat);
      blob.name = 'actorBlobShadow';
      blob.rotation.x = -Math.PI / 2;
      /* y=0.09：石板路的面在 +0.06 左右，贴 0.02 会被铺地整个盖住（马厩的软影同样取 0.09） */
      blob.position.set(0, 0.09, 0.02);
      blob.renderOrder = 2;
      blob.visible = false;
      blob.raycast = () => {};
      blob.userData.aoSkip = true;
      blob.userData.noMerge = true;
      holder.add(blob);
      aNew.blob = blob;
      aNew.meshes = [];
      inner.traverse((o) => { if (o.isMesh) aNew.meshes.push(o); });
      /* 马夫（车夫 + 常驻马夫，同一件 GLB）换一套号衣：只重染色 + 加皮腰带，不动网格
         （理由与色值见文件上方的 liveryMaterial 注释） */
      if (def.id === 'laborer' || def.id === 'groom'){
        /* 先打"脸/手不染"的顶点掩膜，再套号衣材质（掩膜必须在首次渲染前就绪） */
        markLiverySkin(inner);
        for (const o of aNew.meshes){
          const ms = Array.isArray(o.material) ? o.material : [o.material];
          for (const m of ms) liveryMaterial(m, {
            color: def.livery, meshToHolder: o.userData.livMeshToHolder,
            skinColor: def.skinColor,
          });
        }
        aNew.belt = makeGroomBelt(holder, def.belt);
      }
      aNew.shadowCast = true;
      markCasterBoxDirty();
      renderer.shadowMap.needsUpdate = true;   // 静态阴影图补一次，人物有影子
      settleActor(def, true);
      console.log('[actor] 已接入 ' + def.id + '  hip=' + hipH.toFixed(3) + 'm  amp=' + amp.toFixed(3));
    },
    (e) => { if (e && e.total) HOOKS.reportAssetProgress?.(def.url, e.loaded, e.total); },
    (err) => {
      /* 失败不抛：程序化人物继续用 */
      settleActor(def, false, err);
      console.warn('[actor] ' + def.id + ' 加载失败，保留程序化替身：', err && err.message);
    });
}
