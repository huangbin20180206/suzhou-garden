// 16g-actor-swing.js — 2026-12-18 硬化批二十八：自 16-actors.js 原样搬出（逐行原文，声明行只补 `export ` 前缀，函数体逐字节未改）。
// 内容三段：① 演员共享基座——注册表 ACTORS、演员时钟 _t、步态常数 GAIT/STEP_LEN/TURN_GATE、坐凳 SIT、确定性小工具 det/approach、
//   actorRef/turnToward/angDiff/startTrip；② 花圃秋千导演簇（SWING_* / SWG / swingSpot / swingPose / swingWalk / swingOwns / swingReset / tickSwingDirector）；
// 依赖：HOOKS（00-config）、groundHeight（05-water）、ease01（16a-actor-props）、WALK_K（16e-actor-defs）；不 import 16-actors（依赖方向单向）。
// 跨模块写入约定：16-actors 不能给导入绑定 `_t` 赋值 ⇒ 两处 `_t += d` 改走 addActorTime(d)；ACTORS 只读同一数组（push/splice 在原对象上）。
import { HOOKS } from './00-config.js';
import { groundHeight } from './05-water.js';
import { ease01 } from './16a-actor-props.js';
import { WALK_K } from './16e-actor-defs.js';

export const ACTORS = [];
export let _t = 0;

/* ── 步态常数（口径对齐 08d 的 WALK_STRIDE=0.42 / WALK_BOB=0.028）────────────
   相位的推进按**走过的距离**算，不按时间：站下/转身/上坡都不会出现"脚在原地划"。
   步长 0.42m 时，一条腿一个完整周期 = 两步 = 0.84m ⇒ p = 距离/0.42 × π。 */
/* ⚠️⚠️ 2026-12-10 老黄："主、客人走路姿势别扭"。逐帧取骨（outputs/_diag/detail-probe-2026-12-10.mjs，
   pair/enter 段 1400 帧）+ 膝关节符号实测（seat-edge 脚本 exp：child1/lady 小腿 x +0.6 ⇒ 脚往**后**
   0.14~0.20m、往上 ⇒ **正号 = 正常屈膝**，与 KNEEL/SIT 的口径一致），查出步态三处一起反了：
     ① 屈膝符号反：GAIT.knee 取负号 = 膝盖**反关节**往前折（像鸟腿）；
     ② 屈膝相位反：L 腿用 max(0, cos p) —— 大腿 x = amp·sin p、正号朝后 ⇒ cos p>0 是大腿往后蹬的
        **支撑期**。结果：支撑腿反折、摆动腿却伸得笔直，摆动脚在中途最低（实测摆动中点脚踝 0.067，
        比支撑中点 0.086 还低 ⇒ 擦地/入地）；
     ③ 重心起伏反：−bob·cos2p 在两腿**张开**时最高、并拢时最低（实测髋高 0.959 / 0.917），
        真人恰好相反 ⇒ 每步双脚一起离地 4cm，读作"一蹦一蹦"。
   修法：摆动期正号屈膝（GAIT.knee 0.50）；起伏改按腿长几何 −hipH·(1−cos amp)·sin²p（支撑脚全程
   贴地）；踝按屈膝量反补一半（摆动脚不垂脚尖）。步幅 0.42 → 0.48（客人 0.34 → 0.44）：1.95 倍速下
   原步幅是每秒 2.4~3 步的小碎步，与"脚跑在身体前面"那条旧注释的真因其实是 ①②。
   ⚠️ 2026-10-28 那条"后勾 0.40 把胫骨送到髋后、戳出袍面"是在**反关节**下量的，不再适用；
      新屈膝 0.50 只在摆动期、且大腿此时在身前 ⇒ 脚踝离髋后最多 ~0.12m，在袍摆半径之内。 */
export const STEP_LEN = 0.48;
export const GAIT = {
  amp: 0.27,        // 大腿前后摆（≈15.5°；测试到 0.38 裙面仍干净，留余量）
  /* ⚠️ 2026-10-28 屈膝 0.40 → 0.32：后勾把胫骨/鞋送到髋后约 0.25m，正好压在袍摆
     （半径 0.25~0.28）上 ⇒ 后腿从袍面**正面**戳出来（老黄："主人走路时脚和长袍有穿模"）。
     收小后勾 + 走路时裙摆半径放大（radE 的 0.22 那一项），两者一起给脚让位。 */
  /* 大腿前送偏置（2026-12-10）：改正符号后实测支撑脚落点前 +0.14 / 后 −0.33（脚"拖在身后"），
     两腿同加 −0.10rad（往前）把摆动中心挪回髋下。 */
  lead: 0.10,
  knee: 0.50,       // 摆动期屈膝（**正号** = 正常屈膝，2026-12-10 实测改正；旧 −0.32 是反关节）
  foot: 0.12,       // 踝：跟落/趾离的小幅补偿
  bob: 0.022,       // 重心起伏（比散步者 0.028 小一号 —— 人物脚是真的在动）
  hipYaw: 0.055,    // 骨盆扭转
  hipRoll: 0.030,   // 骨盆侧倾（支撑腿一侧高一侧低）
  chestYaw: 0.045,  // 上身反向扭转
  turn: 2.1,        // 原地转身角速度 rad/s（比散步者 4.0 慢：真人不甩头）
};
export const TURN_GATE = 0.55;   // 朝向偏差超过这个就"站住转身"，不再平移

/* ── 坐凳（P2 第二件坐姿：石桌对弈）──────────────────────────────────────────
   与跪坐是两套参数，不是"跪坐的半个"：跪坐是小腿折到身下（髋贴地 0.46），
   坐凳是大腿抬平、小腿垂下来（髋在凳面 0.452 之上）。两者共用同一批裙骨通道。
   实测基数（actor-go-measure.mjs，scholar 1.72m）：
     Hips 在原点以上 **0.937**、凳面 0.452 + 骨盆半径 ≈ 0.09 ⇒ drop ≈ 0.395；
     大腿骨 0.41 / 小腿骨 0.383 —— 髋 0.542（相对地面）抬起平放 ⇒ 膝 0.542、
     踝 0.159，正好落在凳面上方、脚掌踩地。
   lean 是**必需的**，不是风格：凳心离盘心 1.09m，而肩→腕只有 0.489m ⇒
   不往前倾（把肩送到桌沿）手根本够不到盘面（actor-go-measure 的几何账）。
   ⚠️ 腿的角度与 drop 是一组数：只改 drop 会让脚离地/入地，必须一起看脚尖高度。 */
export const SIT = {
  /* foot 取 0：大腿 −1.44 与小腿 +1.50 的净转角 ≈ +0.06（几乎与站姿同向），
     脚掌本来就是平的，再补一个踝角反而会翘脚尖。 */
  /* lean 0.38 / headDown 0.06（2026-10-27 老黄："下棋的两个人还是趴着的，人都没有坐直"）：
     旧值 0.52/0.46 = 上身 30° + 脖子 26°，加起来头压到 56°，画面上是"伏在盘上"。
     脖子这一半是主因（低头 26° 时脸几乎贴盘）。现在**上身 22°、头只低 3.4°**，
     头几乎完全抬起，读作"坐着俯身看棋"。
     ⚠️ 够手的账：坐位往桌心挪 0.24（seatedDefs 的 push），凳心到盘心 ≈0.64，
        肩→腕 0.49 + 前倾送肩 0.11 ⇒ 落子手指尖落在近侧盘边上方 6cm（够不到盘面也认）。
        改 lean / push 必须重跑 go-solve，并确认膝盖没有插进桌柱（膝在 0.54 高、柱半径 0.21）。 */
  drop: 0.395, thigh: 1.44, knee: 1.50, foot: 0.0, lean: 0.38, headDown: 0.06,
  skirtLen: 0.60, skirtRad: 1.35, lift: 1.30, kneeSwap: 1.00,
};

/* 确定性伪随机（不碰全局随机流 —— 铁律 1：装配期多抽一次，其后全园布局整体前移）。
   只用来给"这次停多久"一点变化，不进任何门禁的哈希。 */
export function det(i){
  const s = Math.sin(i * 12.9898 + 78.233) * 43758.5453;
  return s - Math.floor(s);
}
export const approach = (v, t, d)=> (v < t ? Math.min(t, v + d) : Math.max(t, v - d));

export function actorRef(id){ for (const a of ACTORS) if (a.def.id === id) return a; return null; }
/* 站住转（不平移，同 tickRoute 的口径）。返回**转之前**的剩余角差。 */
export function turnToward(a, yawTo, dt){
  let dy = yawTo - a.yaw;
  while (dy > Math.PI) dy -= Math.PI * 2;
  while (dy < -Math.PI) dy += Math.PI * 2;
  const d = GAIT.turn * dt;
  a.yaw += Math.abs(dy) <= d ? dy : (dy > 0 ? d : -d);
  return Math.abs(dy);
}

export const angDiff = (to, from) => {
  let d = to - from;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
};

/* 上车/下车的一段过渡（纯插值，不迈步） */
export function startTrip(a, to, dur, onDone){
  a.ride = null;
  a.trip = { t: 0, dur, from: { x: a.pos.x, y: a.y, z: a.pos.z, yaw: a.yaw },
             to: { x: to.x, y: to.y, z: to.z, yaw: to.yaw === undefined ? a.yaw : to.yaw },
             onDone: onDone || null };
}

/* ══ 花圃秋千：夫人携丫鬟赏花后荡秋千（2026-12-11 · polish19 · 老黄）══════════════════════
   架子在 15g-swing.js（位置与取景理由见其文件头）。这里只管"人"：
     off   —— 照常赏花。夫人在赏花路线第 5 站 [40.35,−12.9] 驻足时，若冷却已到 ⇒ go；
     go    —— 两人各自走到坐板东侧 0.62m 的站位（坐位 z 各 ±0.30），转身面朝东（背对坐板）；
     mount —— 1.2s 退坐上板（startTrip 纯插值，sitTarget=1 同步缓落）；
     swing —— 摆角 θ = A(t)·sin(ωt)，ω = √(g/绳长)（单摆，周期 ≈3.0s）。A 在 5s 内荡起到 0.40rad（23°），
              荡 SWING_RIDE 秒，再用 7s 收住；人随坐板走（ride 通道写 pos/y/yaw + 绕 z 的倾角）；
     dismount —— 摆停后 1.2s 起身回站位，放回原路线（夫人从第 5 站接着走，丫鬟恢复跟随）。
   坐姿：SWING_SIT（SIT 的腿/裙参数 + 端坐 lean）。全程不投影（ride 通道本就算"在动"）。
   ⚠️ 启用条件：HOOKS.swingSpec 存在（15g 已装配、?swing=0 未关）且不在 node 仿真里 ——
      probe/_actor-sim 不装配 15g ⇒ 导演层恒 off，重播基线逐帧不变；webdriver 下默认也关
      （画面门禁不受"夫人此刻在不在秋千上"影响），?swing=1 强开。
   ⚠️ 中途夫人被时辰门控收起（不可见）⇒ 立即复位：下板、回站位、摆角归零。 */
export const SWING_SIT = Object.assign({}, SIT, { lean: 0.10, headDown: 0.05, skirtLen: 0.95, lift: 0.40 });
/* 秋千短坐姿把前襟掀到大腿上方，露出黑色内裤腿；降低前襟抬起量，让外袍继续盖住腿。 */
const SWING_SEAT_CLEARANCE = 0.09;
export const SWING_AMP = 0.40, SWING_RIDE = 26, SWING_UP = 5, SWING_DOWN = 7, SWING_STOP = [40.35, -12.9];
const SWING_COOL = [95, 160];
export const SWING_DIR_ON = (() => {
  try {
    const m = /[?&]swing=([01])\b/.exec(location.search);
    if (m) return m[1] === '1';
    if (typeof globalThis.process !== 'undefined' && globalThis.process.versions && globalThis.process.versions.node) return false;
    return !navigator.webdriver;
  } catch { return false; }
})();
export const SWG = { st: 'off', t: 0, cool: 40, theta: 0, n: 0, riding: false, at: [0, 0] };   // at[i]：go 相位就位度（0 走 / 1 转身 / 2 就位）
const SWING_FACE = Math.PI / 2;            // 面朝 +x（yaw = atan2(dx, dz)）
function swingSpot(i){
  const S = HOOKS.swingSpec;
  return { x: S.x + 0.62, z: S.z + S.seat[i] };
}
/* 坐在板上第 i 位时（摆角 θ）人物原点（脚底）的世界位姿：
   原点相对转轴的局部偏移 = (0, 板面 − 坐着时髋离脚底的高 + 骨盆坐板余量, seat[i])，再绕 z 转 θ。
   髋高 hipH 由步态几何反推（legDrop = hipH·(1−cos amp)，见 loadActor），不另存字段。 */
function swingPose(a, i, theta){
  const S = HOOKS.swingSpec;
  const hipH = a.legDrop > 1e-6 ? a.legDrop / (1 - Math.cos(a.amp)) : a.def.height * 0.52;
  const ly = S.boardTop - (hipH - SWING_SIT.drop - SWING_SEAT_CLEARANCE);
  const c = Math.cos(theta), sn = Math.sin(theta);
  return { x: S.x - ly * sn, y: S.pivotY + ly * c, z: S.z + S.seat[i], yaw: SWING_FACE, tilt: theta };
}
function swingWalk(a, tx, tz, dt){
  const dx = tx - a.pos.x, dz = tz - a.pos.z, dist = Math.hypot(dx, dz);
  a.moved = 0;
  if (dist < 0.04){
    a.moveW = approach(a.moveW, 0, dt / 0.45);
    return Math.abs(angDiff(SWING_FACE, a.yaw)) < 0.06 ? 2 : (turnToward(a, SWING_FACE, dt), 1);
  }
  let dy = angDiff(Math.atan2(dx, dz), a.yaw);
  const dTurn = GAIT.turn * dt;
  if (Math.abs(dy) > TURN_GATE){
    a.yaw += dy > 0 ? dTurn : -dTurn;
    a.step += dt * 0.17;
    a.moveW = approach(a.moveW, 0.32, dt / 0.3);
    return 0;
  }
  a.yaw += Math.max(-dTurn, Math.min(dTurn, dy));
  const v = 0.46 * WALK_K * (1 - 0.5 * (Math.abs(dy) / TURN_GATE));
  const k = Math.min(1, (v * dt) / dist);
  a.pos.x += dx * k; a.pos.z += dz * k;
  a.moved = v * dt; a.step += a.moved;
  a.moveW = approach(a.moveW, 1, dt / 0.40);
  return 0;
}
/* tickRoute 入口调用：go 相位里两人的走路由这里接管（返回 true = 本帧已处理） */
export function swingOwns(a, dt){
  if (SWG.st !== 'go') return false;
  const i = a.def.id === 'madam' ? 0 : a.def.id === 'maid' ? 1 : -1;
  if (i < 0) return false;
  const sp = swingSpot(i);
  SWG.at[i] = swingWalk(a, sp.x, sp.z, dt);
  return true;
}
function swingReset(M, D){
  for (const [a, i] of [[M, 0], [D, 1]]){
    if (!a) continue;
    a.ride = null; a.trip = null; a.sitTarget = 0; a.sitW = 0;
    if (SWG.st !== 'off' && SWG.st !== 'go'){ const sp = swingSpot(i); a.pos.x = sp.x; a.pos.z = sp.z; }
    a.holder.rotation.z = 0;
  }
  SWG.st = 'off'; SWG.t = 0; SWG.theta = 0; SWG.riding = false;
  SWG.cool = SWING_COOL[0] + (SWING_COOL[1] - SWING_COOL[0]) * det(SWG.n++ + 7.7);
  if (HOOKS.setSwingAngle) HOOKS.setSwingAngle(0);
}
export function tickSwingDirector(dt){
  if (!SWING_DIR_ON || !HOOKS.swingSpec) return;
  const M = actorRef('madam'), D = actorRef('maid');
  if (!M || !D) return;
  if (!M.holder.visible){ if (SWG.st !== 'off') swingReset(M, D); else if (HOOKS.setSwingAngle) HOOKS.setSwingAngle(0); return; }
  SWG.t += dt;
  if (SWG.st === 'off'){
    SWG.cool -= dt;
    /* 无人时绳板随风极轻地晃（±0.025rad），一眼看得出是吊着的 */
    if (HOOKS.setSwingAngle) HOOKS.setSwingAngle(0.025 * Math.sin(_t * 0.9) * Math.sin(_t * 0.23));
    if (SWG.cool <= 0 && M.waitT > 0.5 && Math.hypot(M.pos.x - SWING_STOP[0], M.pos.z - SWING_STOP[1]) < 0.12){
      SWG.st = 'go'; SWG.t = 0; SWG.at[0] = 0; SWG.at[1] = 0;
      M.holder.rotation.order = 'ZYX'; D.holder.rotation.order = 'ZYX';
    }
    return;
  }
  if (SWG.st === 'go'){
    if (HOOKS.setSwingAngle) HOOKS.setSwingAngle(0);
    if (SWG.t > 40){ swingReset(M, D); return; }           // 兜底：40s 还没就位（被玩家挡住等）就放弃
    if (SWG.at[0] === 2 && SWG.at[1] === 2){
      SWG.st = 'mount'; SWG.t = 0; SWG.riding = true;
      for (const [a, i] of [[M, 0], [D, 1]]){
        const q = swingPose(a, i, 0);
        a.sitTarget = 1;
        startTrip(a, q, 1.2, null);
      }
    }
    return;
  }
  if (SWG.st === 'mount'){
    if (!M.trip && !D.trip){ SWG.st = 'swing'; SWG.t = 0; }
    else return;
  }
  if (SWG.st === 'swing'){
    const t = SWG.t, T1 = SWING_UP + SWING_RIDE;
    const A = SWING_AMP * (t < SWING_UP ? ease01(t / SWING_UP) : t < T1 ? 1 : 1 - ease01((t - T1) / SWING_DOWN));
    const w = Math.sqrt(9.8 / HOOKS.swingSpec.rope);
    SWG.theta = A * Math.sin(w * t);
    HOOKS.setSwingAngle(SWG.theta);
    for (const [a, i] of [[M, 0], [D, 1]]){
      const q = swingPose(a, i, SWG.theta);
      a.ride = q; a.pos.x = q.x; a.pos.z = q.z; a.y = q.y; a.yaw = q.yaw;
      a.moveW = 0; a.moved = 0; a.sitTarget = 1;
    }
    /* 收住后等到摆角过零附近再起身（不在半空下板） */
    if (t > T1 + SWING_DOWN && Math.abs(SWG.theta) < 0.01){
      SWG.st = 'dismount'; SWG.t = 0;
      HOOKS.setSwingAngle(0);
      for (const [a, i] of [[M, 0], [D, 1]]){
        const sp = swingSpot(i);
        a.sitTarget = 0; a.holder.rotation.z = 0;
        startTrip(a, { x: sp.x, y: groundHeight(sp.x, sp.z), z: sp.z, yaw: SWING_FACE }, 1.2, null);
      }
    }
    return;
  }
  if (SWG.st === 'dismount' && !M.trip && !D.trip && M.sitW < 0.02 && D.sitW < 0.02){
    SWG.riding = false;
    M.waitT = 1.5;                         // 回第 5 站（target 未变）接着往牡丹台走
    swingReset(M, D);
  }
}

/* 批二十八：原 16-actors 里 tickActors / actorStep 的 `_t += d;`。时钟随本模块走，写入只能走这里（import-audit ③ 禁止给导入绑定赋值）。 */
export function addActorTime(dt){ _t += dt; }
