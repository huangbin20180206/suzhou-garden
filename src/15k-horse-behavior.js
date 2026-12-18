// 15k-horse-behavior.js — 2026-12-18 硬化批二十二：自 15c-horse-life.js 原 L23–391 整块搬出（369 行，逐字节未改）。
// 马的生命行为层：HORSE_LIFE 状态机（吃草/受喂/步态/甩尾/抬蹄/冬季白气）、步态相位（gaitPose / updateHorseGait）、贴地软影、白雾网格与诊断。
// 只依赖 00-config / 15b-horse-rig / 15a-shared / 06n-breath 与 vendor，不 import 15c；15c 余部先 import 再 export 列表转出同一绑定（调用方零改动）。
import { mulberry32, HOOKS } from './00-config.js';
import { _stT, advanceStableTime, applyTinkerPose, applyRodinPose, _tv } from './15b-horse-rig.js';
import { THREE } from '../vendor.js';
import { makeSoftAlphaTex } from './15a-shared.js';
import { BREATH, makeBreathMesh, breathDrift, breathFade, writePuff, flushPuffs } from './06n-breath.js';

export const HORSE_LIFE = [];
export const _sr = mulberry32(20261011);          // 私有流：事件间隔/相位/抖颈方向
/* 白雾 billboard 的临时对象（2026-10-27 复核 C1：原来 tickStableLife 每帧 new 四个，
   挪模块级复用 —— 单线程、同步体里用完即弃，与 15b 的 _tq/_te 同一套做法）。 */
const _lifePP = new THREE.Vector3(), _lifeDrift = { x: 0, z: 0 };   // polish7：矩阵 / 四元数改由 06n writePuff 复用

/* 诊断用：返回 HORSE_LIFE 本体（可变）。仅供探针在"冻结相位"下拍步态，
   产品逻辑不读它。用法：const h = m.horseLifeDebug().find(x=>x.gait);
   h.gait.state='move'; h.gait.dist=k; h.gait.phase=p; h.gaitW=1; 再 tick 一次。 */
export function horseLifeDebug(){ return HORSE_LIFE; }
export function horseLifeState(){
  return { n: HORSE_LIFE.length, t: +_stT.toFixed(2),
           horses: HORSE_LIFE.map(h => h.anim
             ? { role: h.role, skeletal: true, bones: Object.keys(h.anim.bones).length,
                 headPitch: +(h.lastHP || 0).toFixed(3), headYaw: +(h.lastHY || 0).toFixed(3),
                 tailYaw: +(h.lastTY || 0).toFixed(3),
                 leg: (h.lastLeg || [0,0,0,0]).map(v => +v.toFixed(3)),
                 /* 2026-10-21 步态诊断：状态/相位/前后行程/权重/世界位置 */
                 gait: h.gait ? { state: h.gait.state, mode: h.gait.mode,
                   dist: +h.gait.dist.toFixed(3), target: +h.gait.target.toFixed(3),
                   phase: +h.gait.phase.toFixed(3) } : null,
                 gaitW: +(h.gaitW || 0).toFixed(3), grazeW: +(h.grazeW || 0).toFixed(3),
                 pos: [+h.group.position.x.toFixed(3), +h.group.position.y.toFixed(3), +h.group.position.z.toFixed(3)],
                 breath: h.breath ? { live: h.breath.filter(b => b.life > 0).length } : null }
             : { role: h.role, skeletal: false,
                 headPitch: +h.mat.userData.rig.head.x.toFixed(3), headYaw: +h.mat.userData.rig.head.y.toFixed(3),
                 tailYaw: +h.mat.userData.rig.tail.x.toFixed(3),
                 jaw: h.mat.userData.rig.jaw ? +h.mat.userData.rig.jaw.x.toFixed(3) : 0,
                 leg: [...h.mat.userData.rig.leg].map(v => +v.toFixed(3)),
                 gaitW: +(h.gaitW || 0).toFixed(3), grazeW: +(h.grazeW || 0).toFixed(3),
                 gait: h.gait ? { state: h.gait.state, dist: +h.gait.dist.toFixed(3),
                   phase: +h.gait.phase.toFixed(3) } : null,
                 pos: [+h.group.position.x.toFixed(3), +h.group.position.y.toFixed(3), +h.group.position.z.toFixed(3)],
                 breath: h.breath ? { live: h.breath.filter(b => b.life > 0).length } : null }) };
}
/* ── 调试钩子（2026-10-19 · 骨链诊断用）：当前姿态 vs 绑定姿态的骨骼四元数 ──
   probe/_tmp-horse-diag9.mjs 用它比对"哪根骨被拧了多少"，定位头/脖撕开的问题。 */
export function tinkerPoseDebug(){
  const e = (q) => { const t = new THREE.Euler().setFromQuaternion(q, 'XYZ');
    return [+t.x.toFixed(3), +t.y.toFixed(3), +t.z.toFixed(3)]; };
  return HORSE_LIFE.map(h => {
    const B = h.anim.bones, R = h.anim.rest, out = {};
    for (const n of Object.keys(R)){
      if (!B[n]) { out[n] = null; continue; }
      out[n] = { now: e(B[n].quaternion), rest: e(R[n]) };
    }
    return { role: h.role, hp: +(h.lastHP || 0).toFixed(3), hy: +(h.lastHY || 0).toFixed(3),
             ty: +(h.lastTY || 0).toFixed(3), bones: out };
  });
}

/* 冬天口鼻白雾（只给辕里那两匹）：**位置在 CPU 上按同一套枢轴/角度复算** —— 顶点是 GPU 改的、
   CPU 不知道，所以这里照抄同一套旋转公式算出**鼻端**，再乘槽位组的世界矩阵。
   ⚠️ 四个纪律：私有流（可复现）、`raycast=()=>{}`（别拦视线判定）、`userData.aoSkip`（不进 GTAO
   法线 pass，否则亮片被当成实体写成一块黑）、**不写任何全局灯光**（与闪电/烟花/流星同一条教训）。 */
/* polish7（2026-12-04）：网格 / 材质改由 06n-breath 共享件建（每实例 aFade 淡入淡出、雾色着色），
   名字仍是 'horseBreath'（layout-fingerprint 按名排除、horse-motion-guard 读 live 数）。 */
export const horseBreathMesh = makeBreathMesh('horseBreath', 48, 0.45);

/* ── 马的步态（2026-10-21）──────────────────────────────────────────────────
   目标：院中那匹灰马不再"站桩"，会自己走几步、偶尔小跑、停下吃草。
   做法是**程序化四拍步态**，不烘焙动画片段：
     · 每腿一个相位；着地段 hoof 相对身体向后匀速走，抬腿段折腿前摆；
     · 身体前进速度 = 步幅 / 周期（stride 与 speed 绑定）⇒ 脚不打滑；
     · 四个相位错开（走：左后→左前→右后→右前；跑：对角两拍）；
     · 头/颈/尾仍由 tickStableLife 的原有小动作驱动，不冲突。
   ⚠️ 前腿 +X = 向前抬；后腿 +X = 向后抬（Blender 实测）⇒ 生成器统一用"向前为正"，
     到 applyTinkerPose 里后腿取负号。 */
export const HORSE_GAIT = {
  /* 2026-10-21 首轮实拍：幅度 0.30/0.42 在近景读作"腿叉得很开" ⇒ 收到 0.26/0.34。
     步幅仍与速度绑定（stride = 2·腿长·sinA / 着地比 ≈ 0.72m）。 */
  walk: { A: 0.28, lift: 0.52, stance: 0.62, stride: 0.75, speed: 0.78, bob: 0.016 },
  trot: { A: 0.34, lift: 0.62, stance: 0.47, stride: 1.24, speed: 1.85, bob: 0.024 },
};
/* 会走动的马用贴地软阴影（理由见 loadStableHorses 里 castShadow 那段）。
   64×64 径向渐变、只做一次材质；平面挂槽位组、y≈地面。 */
export let _horseBlobMat = null;
export function attachHorseBlob(slot){
  if (!_horseBlobMat){
    /* ⚠️ 用 map 不用 alphaMap：makeSoftAlphaTex 的渐变在**alpha 通道**里，
       alphaMap 只读绿通道（白底全 1）⇒ 会变成一块实心黑方块/或干脆看不见。
       map 的 RGB 是白的、乘 color=黑 ⇒ 黑色，透明度走 alpha 通道的径向渐变。 */
    _horseBlobMat = new THREE.MeshBasicMaterial({
      map: makeSoftAlphaTex(), color: 0x000000,
      transparent: true, opacity: 0.30, depthWrite: false,
    });
  }
  const m = new THREE.Mesh(new THREE.PlaneGeometry(1.18, 2.30), _horseBlobMat);
  m.name = 'horseBlobShadow';
  m.rotation.x = -Math.PI / 2;
  /* ⚠️⚠️ 2026-10-27 修「马四肢底部有明显的拖影/重影」（老黄）：
     原来抬到 **+0.09**（当年是为了压住院里的棕色"磨损土斑"，它在 gy+0.05），
     结果这块 1.18×2.30 的黑面片**悬在蹄底上方 9cm**、正好横切四条小腿的下段 ——
     相机在上方看时，每只蹄子的下半截都在它后面，被压暗成一片"重影"。
     现在：土斑是不写深度的半透明层（renderOrder 0），软影 renderOrder 2 本来就画在它
     之后 ⇒ 不需要再靠高度压它。降到 **+0.02**：只在蹄底那一小圈上，既压不住土斑、
     也不切腿。 */
  m.position.set(0, 0.02, 0);
  m.renderOrder = 2;
  m.raycast = () => {};
  m.userData.aoSkip = true;
  m.userData.noMerge = true;      // 别被 mergeStatics 烘进静态大网（它要跟着马走）
  slot.group.add(m);
  slot.blob = m;
}
export const GAIT_OFFSET = {
  walk: { HL: 0.00, FL: 0.25, HR: 0.50, FR: 0.75 },
  trot: { FL: 0.00, HR: 0.00, FR: 0.50, HL: 0.50 },
};
/* out（可选，2026-11-24 · 第 5 批）：复用的 {FL,FR,HL,HR → [u,lift,toe]}。走动的马每帧都调，
   原来每次新建 1 个对象 + 4 个数组 + 键名数组；调用方给自己那匹马的一份（h._gaitOut）即零分配。
   ⚠️ 不能全局共用一份：h.gaitLegs 要留到 15b 写姿态时读，几匹马同帧走会互相覆盖。 */
const GAIT_KEYS = ['FL', 'FR', 'HL', 'HR'];
export function gaitPose(mode, phase, out){
  const D = HORSE_GAIT[mode] || HORSE_GAIT.walk;
  const off = GAIT_OFFSET[mode] || GAIT_OFFSET.walk;
  if (!out) out = {};
  for (let ki = 0; ki < 4; ki++){
    const k = GAIT_KEYS[ki];
    let p = (phase + (off[k] || 0)) % 1;
    if (p < 0) p += 1;
    let u, lift, toe;
    if (p < D.stance){
      /* 着地段：hoof 相对身体从 +A 匀速走到 −A（世界坐标里是踩住的）。 */
      const q = p / D.stance;
      u = D.A * (1 - 2 * q);
      lift = 0.05 * Math.sin(Math.PI * q);
      toe = 0;
    } else {
      /* 抬腿段：折腿 + 前摆，落地前把蹄放平。 */
      const q = (p - D.stance) / (1 - D.stance);
      const s = q * q * (3 - 2 * q);
      u = -D.A + 2 * D.A * s;
      lift = D.lift * Math.sin(Math.PI * q);
      toe = lift * 0.55;
    }
    const o = out[k] || (out[k] = [0, 0, 0]);
    o[0] = u; o[1] = lift; o[2] = toe;
  }
  return out;
}
/* 2026-10-29：把人（马夫）贴在马身边作业的那段时间把马按住。
   "喂草/刷毛的时候马自己走开"在现实里不会发生，而在本项目里更严重：站位是按马的
   实时位置算的，马一迈步人就站进马身里（老黄报的"从马的身体中间穿过"）。
   hold 只冻结**位置与步态**，低头吃草/甩尾/抬蹄那些姿态照旧（所以画面不僵）。 */
export function holdHorse(h, on){ if (h) h.hold = !!on; }
export function updateHorseGait(h, dt){
  const G = h.gait;
  /* 被套在行驶中的马车上时，位置与腿相位由 travelCarriagePlace 统一写
     （口径 = 车的里程，不是马自己的状态机）—— 这里必须整个让开，否则两边每帧打架。 */
  if (h.driving) return;
  if (!G || !h.home || !h.groundY) return;
  /* 被按住的马：钉在吃草状态、计时不往下走 ⇒ 不切到 move、位置原地不动 */
  if (h.hold){ G.state = 'graze'; if (G.timer < 0.8) G.timer = 0.8; }
  G.timer -= dt;
  if (G.state === 'graze'){
    if (G.timer <= 0){
      G.state = 'move';
      G.target = G.target > 0.01 ? 0 : G.lane;
      /* 往前才可能小跑；退回去只能慢步（马不会倒着跑）。 */
      G.mode = (G.target > 0.01 && _sr() < 0.22) ? 'trot' : 'walk';
    }
  } else if (G.state === 'move'){
    const D = HORSE_GAIT[G.mode];
    const d = G.target - G.dist;
    /* 退回去按 0.55 倍速（马倒着走本来就慢），避免读成"快退"。 */
    const step = D.speed * (d < 0 ? 0.55 : 1) * dt;
    G.dist += (d > 0 ? 1 : -1) * Math.min(step, Math.abs(d));
    if (Math.abs(G.target - G.dist) < 0.003){
      G.state = 'graze';
      /* 院场窄、单程只有 0.75m ⇒ 别让它"走一步就站着吃十几秒"，
         缩短吃草停顿，让人更常看到它在走（2026-10-21 调）。 */
      G.timer = 3.5 + _sr() * 4.5;
    }
  }
  /* 权重：走动时步态 1、吃草时 0；吃草动作反向。两者都做斜坡，避免一帧切。 */
  const wantG = (G.state === 'move') ? 1 : 0;
  h.gaitW += (wantG - h.gaitW) * Math.min(1, dt * 3.2);
  const wantGraze = (G.state === 'move') ? 0 : 1;
  h.grazeW += (wantGraze - h.grazeW) * Math.min(1, dt * 2.6);
  /* 相位按"带符号的实际位移"推进 —— 站着不动时相位不空转；
     后退时 delta<0 ⇒ 相位倒着走，着地腿相对身体向前，读作"倒着迈步"而不是滑行。 */
  const delta = G.dist - (G.lastDist || 0);
  G.lastDist = G.dist;
  const D = HORSE_GAIT[G.mode];
  if (h.gaitW > 0.001){
    /* 步幅：只有 walk 能用 h.strideWalk（它按 walk 的摆角 A=0.28 标定）；
       trot 的摆角是 0.34、着地比也不同，套用 walk 的步幅会把相位推快约 1.87 倍，
       读作"碎步打滑"（2026-10-27 修）。trot 用模式常量，与 15d 马车处的 1.24 同口径。 */
    const stride = (G.mode === 'walk' && h.strideWalk) ? h.strideWalk : D.stride;
    G.phase = (G.phase + delta / stride) % 1;
    h.gaitLegs = gaitPose(G.mode, G.phase, h._gaitOut || (h._gaitOut = {}));   // 每匹马一份复用（见 gaitPose）
    h.gaitBob = Math.sin(G.phase * Math.PI * 4) * D.bob;
  } else {
    h.gaitLegs = null;
    h.gaitBob = 0;
  }
  /* 位移只沿"槽位朝向"前后，不转向 —— 院场窄，转身会扫到栅栏/马车。 */
  const fx = Math.sin(h.home.yaw), fz = Math.cos(h.home.yaw);
  const x = h.home.x + fx * G.dist;
  const z = h.home.z + fz * G.dist;
  h.group.position.set(x, h.groundY(x, z) + (h.gaitBob || 0), z);
  h.group.rotation.y = h.home.yaw;
}

/* 每帧：① 推每匹马的姿态角；② 冬天喷白雾。dt 用主循环的仿真步长（与固定步长累加器同一根时钟）。 */
/* 每马每帧的抬蹄量（2026-11-24 · 第 5 批：原每帧 new [0,0,0,0]）。只在 tickStableLife 单匹马的循环体里写、
   当场交给 applyTinkerPose / applyRodinPose（二者只读 / 拷值，不留引用）。 */
const _leg4 = [0, 0, 0, 0];
function anyBreathAlive(){
  for (const h of HORSE_LIFE){
    if (!h.breath) continue;
    for (const b of h.breath) if (b.life > 0) return true;
  }
  return false;
}
export function tickStableLife(dt){
  if (!HORSE_LIFE.length) return;
  /* 仿真时钟由 15b 持有（原来就是本文件里的一个 let）——本模块只读，推进走这个函数 */
  const t = advanceStableTime(dt);
  /* polish7：白气不再只认"面板季节 == winter"，改看 06n 按苏州气候算出的可见度
     （冬日清晨最浓、冬日正午很淡、深秋寒晨也会有）。旧变量名 winter 保留，语义 = "此刻呵气可见"。 */
  const winter = BREATH.vis > BREATH.minVis;
  let puff = 0;
  /* 白雾 billboard 的临时对象（2026-10-27 复核 C1：原来每帧 new 四个，挪模块级复用；
     单线程、本函数同步体里用完即弃，与 15b 的 _tq/_te 同一套做法）。 */
  const PP = _lifePP;
  for (const h of HORSE_LIFE){
    const ph = h.phase;
    /* 2026-10-21：步态（走/小跑/停下吃草）—— 只有配了 gait 的马会动，其余原样。 */
    if (h.grazeW == null) h.grazeW = (h.role === 'graze' || h.role === 'fed') ? 1 : 0;
    if (h.gaitW == null) h.gaitW = 0;
    if (h.gait) updateHorseGait(h, dt);
    /* ① 底噪：所有马都有的慢微动。
       ⚠️⚠️ 2026-10-11 **全面加大**（老黄："马蹄和马尾会不规则动，也看不到"）——
       先证伪了"伪蒙皮没生效"：outputs/_diag/horse-rig-pixel.mjs 冻结帧 A/B 实测
       rig 角度 0 → 0.6rad **确实改了 2393 像素**（自检 0、可逆）⇒ 注入是好的。
       真因是**幅度太小**：上一版底噪 0.014 / 0.022 / 0.11 rad（= 0.8° / 1.3° / 6.3°），
       而「马厩」机位在 15~25m 外 —— 按上面那次实测的比例，0.03 rad 连 20 像素都不到，
       等于没动。
       ⚠️⚠️ 2026-10-21 **回撤一部分幅度**（老黄："动作抽搐"）：原来为了让远处"看得见"
       把幅度开很大，但**马的动作是慢的**——一匹马甩尾/抖颈是"缓缓地"，
       大幅度 + 高频率 = 抽搐/惊跳。⇒ ①底噪幅度降回温和（尾 0.30→0.22rad）；
       ②脉冲事件**拉长 + 降幅**（甩尾 0.60rad/0.9s → 0.34rad/1.6s；抬蹄 0.52rad/1.6s
       → 0.30rad/2.2s）；③抖颈里的 `sin(u*20)`（≈11 rad/s，24fps 下 0.46rad/帧 = 26°/帧）
       降成 `sin(u*5)`（≈2.8 rad/s ⇒ 0.12rad/帧）—— 这条是"抽搐"的主犯。 */
    const leg = _leg4; leg[0] = 0; leg[1] = 0; leg[2] = 0; leg[3] = 0;   // 复用（原每马每帧新数组）；15b 只读 / 拷值
    const { headPitch, headYaw, tailYaw } = horseAmbientPose(h, dt, t, leg, ph);   // 批五十六：原 L256–258 + L260–308 的姿态角度内联段原样抽去同文件 horseAmbientPose
    /* ⑤ 写姿态：Tinker 走骨骼；Rodin/程序化替身走旧伪蒙皮 uniform */
    if (h.anim){
      applyTinkerPose(h, headPitch, headYaw, tailYaw, leg, dt);
    } else {
      applyRodinPose(h, headPitch, headYaw, tailYaw, leg);
    }

    /* ⑥ 冬天：口鼻喷白雾。Tinker 用**鼻骨世界坐标**（真实跟随低头/抬头），
       替身仍用旧的枢轴公式；六匹 Tinker 都会喷。 */
    if (h.breath && winter && puff < 42){
      h.breathNext -= dt;
      if (h.breathNext <= 0){
        h.breathNext = 2.4 + _sr() * 2.6;
        const b = h.breath[h.breathCur = (h.breathCur + 1) % h.breath.length];
        b.life = 1.35;
        if (h.anim){
          const nose = h.anim.bones['noseL'] || h.anim.bones['DEF-noseL'] || h.anim.bones['ORG-head'];
          if (nose) nose.getWorldPosition(_tv);
          else _tv.set(0, 1.2, 0);
          b.x = _tv.x; b.y = _tv.y; b.z = _tv.z; b.world = true;
          h.flare = 0.42;                              // 喷气时鼻孔同步扩一下
        } else {
          const rig = h.mat.userData.rig;
          const a = rig.head.x, p = h.piv.neck;
          let dy = h.nose[1] - p[1], dz = h.nose[2] - p[2];
          const cs = Math.cos(a), sn = Math.sin(a);
          b.x = h.nose[0]; b.y = p[1] + dy * cs - dz * sn; b.z = p[2] + dy * sn + dz * cs;
          if (rig.head.y !== 0){ const c2 = Math.cos(rig.head.y), s2 = Math.sin(rig.head.y);
            const dx2 = b.x - h.nose[0]; b.x = h.nose[0] + dx2 * c2 + (b.z - h.nose[2]) * s2; }
          b.world = false;
        }
        b.vx = 0.10 * (_sr() - 0.5); b.vy = 0.30 + 0.12 * _sr(); b.vz = -0.12 - 0.10 * _sr();
        h.alive = true;
      }
    }
  }
  HOOKS.updateTravelBridles?.();  // 马头姿态已写完，再更新两侧缰绳的真实端点
  /* ⑥ 把白雾写进实例矩阵（相机朝向的 billboard；只算"活着"的那些）*/
  const im = horseBreathMesh;
  if (im){
    const anyLife = anyBreathAlive();                   // 原为每帧两层 some 闭包
    if (!anyLife){ if (im.count !== 0) flushPuffs(im, 0); }
    else {
      breathDrift(_lifeDrift);
      for (const h of HORSE_LIFE){
        if (!h.breath) continue;
        /* polish7：槽位组世界矩阵每匹马每帧只更一次（原来每团白雾各调一次 updateWorldMatrix(true)，
           最多 42 团 × 整条父链） */
        let gmReady = false;
        for (const b of h.breath){
          if (b.life <= 0) continue;
          b.life -= dt; b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt;
          const u = 1 - b.life / 1.35;                       // 0→1
          /* ⚠️ 白雾尺寸 0.16→0.66m：实测在近景里是一团**糊住整张脸**的白饼（老黄会读成
             "马嘴里塞了棉花"）。真马呵气是一小团 ⇒ 收到 0.09→0.30m。 */
          const size = 0.09 + 0.21 * u;
          if (puff < im.instanceMatrix.count){
            PP.set(b.x, b.y, b.z);
            if (!b.world){ if (!gmReady){ h.group.updateWorldMatrix(true, false); gmReady = true; } PP.applyMatrix4(h.group.matrixWorld); }
            /* polish7：风漂在**世界**坐标里加（局部点已在上一行变到世界），按已活时长累计 */
            const age = 1.35 - b.life;
            writePuff(im, puff, PP.x + _lifeDrift.x * age, PP.y, PP.z + _lifeDrift.z * age, size, breathFade(u));
            puff++;
          }
        }
      }
      flushPuffs(im, puff);
    }
  }
}

/* 批五十六：tickStableLife 的姿态角度计算段（底噪 / 甩尾 / 鼻翼 / 抬蹄 / 各角色支）原样抽成同文件私有 helper。
   吃形参 h（这匹马）、dt、仿真时钟 t、已复用的四元腿数组 leg、相位 ph（= h.phase）；只算角度、写进 leg，不写骨骼（⑤ 写姿态留在 tickStableLife）。 */
function horseAmbientPose(h, dt, t, leg, ph){
  let headPitch = 0.030 * Math.sin(t * 0.90 + ph);
  let headYaw   = 0.050 * Math.sin(t * 0.37 + ph * 1.7);
  let tailYaw   = 0.22 * Math.sin(t * 0.95 + ph) + 0.05 * Math.sin(t * 2.30 + ph * 2.1);
  /* 甩尾 + 抬蹄：**所有角色共用** ——"休息的马匹也会不规则动"是明确要求，
     上一版只有吃草那两匹有甩尾、只有辕里那两匹有抬蹄 ⇒ 厩内和马厩旁边那两匹
     是完全静止的（正是老黄说"看不到"的那几匹）。 */
  h.flick -= dt;
  if (h.flick <= 0){ h.flick = 5.0 + _sr() * 9.0; h.flickT = 1.6; }
  if (h.flickT > 0){ const u = 1 - h.flickT / 1.6; tailYaw += 0.34 * Math.sin(Math.PI * Math.min(1, u)); h.flickT -= dt; }
  /* 2026-10-21：偶尔喷一下鼻翼（"噘嘴/打响鼻"里最轻的一档）。
     flare 由 applyTinkerPose 逐帧衰减，所以这里只负责"点一下"。 */
  if (h.flareNext == null) h.flareNext = 2.5 + _sr() * 4.0;
  h.flareNext -= dt;
  if (h.flareNext <= 0){
    h.flare = Math.min(0.16, (h.flare || 0) + 0.14);
    h.flareNext = 4.0 + _sr() * 7.0;
  }
  /* 走/跑的时候不叠加"原地点蹄"事件（步态已经给了四条腿），否则停下瞬间会跳一下。 */
  if (!(h.gaitW > 0.20)){
    h.hoofNext -= dt;
    if (h.hoofT > 0){
      const u = 1 - h.hoofT / 2.2;
      leg[h.hoofLeg] = 0.30 * Math.sin(Math.PI * Math.min(1, u));   // 前腿绕 X 转 ⇒ 蹄往前抬起
      h.hoofT -= dt;
    } else if (h.hoofNext <= 0){ h.hoofT = 2.2; h.hoofNext = 7 + _sr() * 11; h.hoofLeg = h.hoofLeg ? 0 : 1; }
  }
  if (h.role === 'graze' || h.role === 'fed'){
    /* ② 悠闲吃草：慢速点头（吃一口、抬一下）—— 幅度从 4.9°/3.3° 提到 12.6°/8.6°。
       走动时按 grazeW 渐隐（否则"低着头走路"）。 */
    const gw2 = h.grazeW == null ? 1 : h.grazeW;
    headPitch += (h.role === 'graze' ? 0.22 : 0.15) * Math.sin(t * 0.30 + ph) * gw2;
    headYaw   += 0.05 * Math.sin(t * 0.21 + ph * 1.3) * gw2;
    /* 走动时头随躯干轻微上下，读起来不是"头钉在空中"。 */
    headPitch += 0.030 * Math.sin((h.gait ? h.gait.phase : 0) * Math.PI * 4) * h.gaitW;
  } else if (h.role === 'harnessed'){
    /* ③ 辕里待发：平时安静；偶尔"仰天抖颈"。
       ⚠️ 2026-10-21：`sin(u*20)`（11 rad/s ⇒ 24fps 下 26°/帧）是"抽搐"主犯 ⇒ 降到 sin(u*5)；
          幅度也收一点（抬头 0.34→0.26rad、摇头 0.18→0.11rad）—— 马的抖颈是慢的。 */
    h.headNext -= dt;
    if (h.headT > 0){
      const u = 1 - h.headT / 1.8;                      // 0→1 一次事件
      const env = Math.sin(Math.PI * Math.min(1, u));   // 起落包络（连续）
      headPitch -= 0.26 * env;                          // 负 = 抬头
      headYaw   += 0.11 * h.headSide * env * Math.sin(u * 5);
      h.headT -= dt;
    } else if (h.headNext <= 0){ h.headT = 1.8; h.headNext = 9 + _sr() * 11; h.headSide = _sr() < 0.5 ? -1 : 1; }
  } else {
    /* ④ 厩内 2 匹：慢慢转头看看 + 低头嗅一下脚下的草 / 抬头 —— 上一版只有 ±3.4° 转头，
       出图判读"厩里两匹完全静止"。 */
    headYaw   += 0.12 * Math.sin(t * 0.13 + ph * 2.3);
    headPitch += 0.16 * Math.sin(t * 0.16 + ph * 1.7);
  }
  return { headPitch, headYaw, tailYaw };
}
