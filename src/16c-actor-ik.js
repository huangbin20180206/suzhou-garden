// 16c-actor-ik: 正堂端坐手臂 IK 与骨骼姿态写入簇（从 16-actors.js 原样搬出 · 2026-12-17 工程治理第 2–8 周硬化）
// 纯搬家，逐字节未改函数体；只加了 export 关键字与 setArmCtx 写入器。
// 为什么独立：这 31 个顶层节点只被 advance() 调用（setS 写骨骼四元数、hallArmIK/handOrient 解手臂与手指、
// fingerReset 复原手指、armBase*Of/handBaseOf 给垂手基准），不依赖场景/演员表，是全文件唯一封闭的姿态纯计算簇。
// 状态约定：_setA / _armRelaxed / _armADK / _armAd 由 setArmCtx() 在每轮演员迭代开头写入（原先三处直接赋值）；
// _poseQ / _SB / setS / armBase*Of / handBaseOf 由 16-actors.js 的 advance() 直接使用 —— 共享同一批对象，语义与原模块级变量相同。
import { THREE } from '../vendor.js';
import { HOOKS } from './00-config.js';

/* 骨骼姿态写入用的临时对象（2026-10-27 复核 C1：原来在 advance() 里每帧 new，
   挪到模块级复用 —— 单线程、advance 同步体里用完即弃，共享安全）。 */
export const _poseQ = new THREE.Quaternion();
export const _poseE = new THREE.Euler();
/* advance() 的 set / armBaseX / armBaseZ / handBase 由每帧闭包改成模块函数（见文件头"帧内零分配"）。
   当前演员与垂手参数放在下面几个模块变量里，每轮演员迭代开头写入。
   set 与原闭包一样写 _poseE / _poseQ（原闭包里的 e / q 就是这两个对象），语义不变。 */
let _setA = null, _armRelaxed = null, _armADK = 0, _armAd = 0;
/* 跨模块写入走 setter（import-audit ③ 禁止给导入绑定赋值）。两个写入点与原来一一对应：
   · setSetA(a) —— 原每轮迭代开头的 `_setA = a;`（步态 setS 之前就要生效）；
   · setArmCtx(relaxed, ADK, ad) —— 原 `_armRelaxed = relaxed; _armADK = ADK; _armAd = ad;` 三连。 */
export function setSetA(a){ _setA = a; }
export function setArmCtx(relaxed, ADK, ad){ _armRelaxed = relaxed; _armADK = ADK; _armAd = ad; }
const _HB_L = [0, 0, 0], _HB_R = [0, 0, 0];
/* setS：setBone 的"标量槽"版（2026-11-26 · 执行效率批 · 多物体运动）。
   advance() 体量太大，V8 的内联预算在它身上早早用完 ⇒ setBone **不被内联**（--trace-turbo-inlining 实测），
   每次 set(name, x, y, z) 都要把非整数的 x/y/z 各装一个 HeapNumber 才能过调用边界 ——
   每帧 10 人 × 二三十次 ≈ 上千个装箱，是 advance 自身分配的大头。
   改成调用方先写进模块级 Float64Array（_SB，写入不装箱）再只传骨名。求值顺序 = 原实参从左到右，
   数值逐位相同（Float64Array 保 −0 / NaN），四份重播基线是判据。
   ⚠️ advance() 里新写骨骼姿态照这个样子：`(_SB[0] = x, _SB[1] = y, _SB[2] = z, setS('Bone'))`。 */
export const _SB = new Float64Array(3);
export function setS(name){
  const a = _setA;
  const bone = a.bones[name], rest = a.base[name];
  if (!bone || !rest) return;
  _poseE.set(_SB[0], _SB[1], _SB[2], 'XYZ');
  _poseQ.setFromEuler(_poseE);
  bone.quaternion.copy(rest).multiply(_poseQ);
}
/* ── 正堂端坐的手臂：世界空间两段 IK（2026-12-10）────────────────────────────
   老黄："仔细看主客人的手臂，一定有什么地方错了，不然不会如此扭曲和怪异"。
   ⚠️⚠️ 真因：SIT_ARM / TEA_SIT_ARM 是**叠在 RELAXED_ARM 上的欧拉补偿角**，而这两件人物的
   左右上臂局部轴并不镜像（RELAXED_ARM 注释里"x 两侧同号是试出来的"、HAND_ROLL 按 laborer 绑定点解），
   于是同一组 x/z 补偿在一侧是"前屈+外展"、在另一侧混进了**上臂自转**：肘尖翻向前、前臂拧成麻花、
   手腕折下去垂在两膝之间（正面截图里两人四只手都是这个样子）。再扫一轮角度只是换一种拧法。
   修法：不再猜轴。每帧从骨骼**世界坐标**取 肩/肘/腕 与 髋/膝，给出手腕该落的点
   （大腿面、膝后约 0.4 腿长处，略偏外；奉茶时右手在胸前），按两段骨长解出肘位
   （肘尖朝后外下），再用"最小旋转"把上臂、前臂各转到位 —— 最小旋转不引入自转，
   上臂原有的扭角（站姿垂手那套）原样保留，所以不会再拧。按 st2 与原姿态 slerp 过渡。 */
const _ikS = new THREE.Vector3(), _ikE = new THREE.Vector3(), _ikW = new THREE.Vector3(), _ikT = new THREE.Vector3();
const _ikP = new THREE.Vector3(), _ikN = new THREE.Vector3(), _ikA = new THREE.Vector3(), _ikB = new THREE.Vector3();
const _ikH = new THREE.Vector3(), _ikK = new THREE.Vector3(), _ikC = new THREE.Vector3(), _ikO = new THREE.Vector3();
const _ikF = new THREE.Vector3(), _ikQ = new THREE.Quaternion(), _ikQw = new THREE.Quaternion(), _ikQp = new THREE.Quaternion();
const _ikQ0 = new THREE.Quaternion(), _ikQ1 = new THREE.Quaternion();
const HALL_ARM_IK = {
  along: 0.62,     // 腕落在 髋→膝 的 62% 处（手掌再往前 ~8cm，指尖到膝盖上沿）
  up: 0.11,        // 大腿骨轴到大腿面 + 袍子厚度
  out: 0.035,      // 略偏大腿外侧（两手不并到腿缝里）
  /* 2026-12-10 二改（老黄："手肘和手部形态有问题"）：外 0.55 太大 ⇒ 两肘张成"鸡翅"。
     端坐时上臂应贴着身侧、肘尖朝后下 ⇒ 外 0.18 / 后 0.85 / 下 0.50。 */
  pole: [0.18, -0.85, -0.50],   // 肘尖朝向：外 / 后 / 下（人物自身坐标）
  offer: [0.28, -0.20, 0.12],   // 奉茶右腕：肩前 0.28 / 下 0.20 / 往内 0.12（盏在胸前、略低于下巴）
  restCurl: [0.22, 0.30, 0.12],  // 搭腿：近节 / 中节 / 拇指 微屈（手指自然松弛，不是直板）
  gripCurl: [0.62, 0.50, 0.45],  // 托盏：四指托住盏底外沿（四改：卷满会挡在盏前、看着像穿进盏里），拇指扶盏腹
};
/* 手掌在世界里摆正（2026-12-10 二改）：
   一改只解了肩/肘/腕三点，手骨仍沿用站姿的局部角 ⇒ 前臂一转向，手腕就折成钩子、掌心乱朝。
   这里同样不猜局部轴：指向 f = 腕→中指根，拇指侧 l = 中指根→食指根（食指总在拇指一侧）。
   ① 最小旋转把 f 转到目标指向；② 绕 f 自转，把 l 转到目标拇指侧。
   解剖关系（与左右无关）：掌心朝下 ⇔ 拇指朝内侧；掌心朝上 ⇔ 拇指朝外侧。
   ⚠️ 实拍（detail-ik2）：按"食指根在拇指侧"摆出来四只手**掌心全朝上** ⇒ 这两件 glb 的
      Index* 骨实际落在小指一侧（绑定命名与几何相反）。所以下面 l 取的是"小指侧"，
      目标方向与上式相反：搭腿 l→外侧，托盏 l→内侧。
   ③ 手指绕 (f × 掌心法线) 卷向掌心（右手定则，正角即卷向掌心，与骨骼局部轴无关）。 */
const _hoM = new THREE.Vector3(), _hoI = new THREE.Vector3(), _hoF = new THREE.Vector3(), _hoL = new THREE.Vector3();
const _hoX = new THREE.Vector3();
/* 主人 fig-scholar 五指齐全（含 Ring/Little 与 Distal），客人 fig-guest 只有 Index/Middle/Thumb；缺的骨跳过。
   ⚠️ 实拍（detail-ik4）：只卷食/中两指时，无名指/小指仍平伸，托盏手看上去整只是平的。 */
export const FINGER_CHAINS = ['Index', 'Middle', 'Ring', 'Little'];
let thumbAim = null, thumbAimW = 0, cupAvoid = null;
const _icP = new THREE.Vector3();
/* 点是否落进盏身（盏底在 cupAvoid、竖直；口径 底 0.028 → 口 0.039、高 0.046；外加 1cm 指厚） */
function inCup(b){
  if (!b || !cupAvoid) return false;
  b.getWorldPosition(_icP).sub(cupAvoid);
  const h = _icP.y;
  if (h < -0.008 || h > 0.052) return false;
  const r = 0.028 + 0.011 * Math.min(1, Math.max(0, h / 0.046)) + 0.010;
  return _icP.x * _icP.x + _icP.z * _icP.z < r * r;
}
const _thQ = new THREE.Quaternion();
export function handOrient(a, side, fDes, lDes, pn, curl, wt){
  const B = a.bones, hd = B[side + 'Hand'], mp = B[side + 'MiddleProximal'], ip = B[side + 'IndexProximal'];
  if (!hd || !mp || !ip || wt < 1e-3) return false;
  _ikQ0.copy(hd.quaternion);
  hd.getWorldPosition(_ikH); mp.getWorldPosition(_hoM);
  _hoF.subVectors(_hoM, _ikH).normalize();
  ikRotateWorld(hd, _ikQ.setFromUnitVectors(_hoF, fDes));
  mp.getWorldPosition(_hoM); ip.getWorldPosition(_hoI);
  _hoL.subVectors(_hoI, _hoM); _hoL.addScaledVector(fDes, -_hoL.dot(fDes));
  _hoX.copy(lDes).addScaledVector(fDes, -lDes.dot(fDes));
  if (_hoL.lengthSq() > 1e-10 && _hoX.lengthSq() > 1e-10){
    _hoL.normalize(); _hoX.normalize();
    ikRotateWorld(hd, _ikQ.setFromUnitVectors(_hoL, _hoX));
  }
  if (wt < 0.999){ hd.quaternion.copy(_ikQ0.slerp(hd.quaternion, wt)); hd.updateMatrixWorld(true); }
  /* 手指先归位到绑定姿态（多数指骨不是每帧由 setS 重写的 —— 不归位，世界系增量旋转会逐帧累加、越卷越多） */
  fingerReset(a, side);
  /* 手指卷曲：轴 = f × 掌心法线 */
  _hoX.crossVectors(fDes, pn);
  if (_hoX.lengthSq() < 1e-10) return true;
  _hoX.normalize();
  /* ⚠️ 实拍（detail-ik3）：按右手定则卷，托盏的四指却是平伸 —— 这套绑定手指骨的子骨方向与
     "腕→中指根"不完全共线，单靠轴向判正负靠不住。⇒ 每条指链先卷近节、量子骨到掌心法线的
     投影是否变大，变小就反向（−2θ），中节/拇指沿用同一符号。 */
  /* 托盏防穿模（2026-12-10 四改，老黄："手指和茶杯穿模"）：每条指链从满卷开始，
     指节/指尖若落进盏身（按盏的上下口径 + 1cm 指厚算），就松 20% 重来，直到不穿或伸平。 */
  const R = a._fingerRest;
  for (let c = 0; c < FINGER_CHAINS.length; c++){
    const n = side + FINGER_CHAINS[c];
    const p0 = B[n + 'Proximal'], p1 = B[n + 'Intermediate'], p2 = B[n + 'Distal'], p3 = B[n + 'Distal_end'];
    if (!p0) continue;
    for (let t = 1; t > -0.01; t -= 0.2){
      if (t < 1){
        if (R[n + 'Proximal']) p0.quaternion.copy(R[n + 'Proximal']);
        if (p1 && R[n + 'Intermediate']) p1.quaternion.copy(R[n + 'Intermediate']);
        if (p2 && R[n + 'Distal']) p2.quaternion.copy(R[n + 'Distal']);
        p0.updateMatrixWorld(true);
      }
      const k = Math.max(0, t) * wt;
      const sg = curlSigned(p0, p1, _hoX, pn, curl[0] * k);
      if (p1) ikRotateWorld(p1, _ikQ.setFromAxisAngle(_hoX, sg * curl[1] * k));
      if (p2) ikRotateWorld(p2, _ikQ.setFromAxisAngle(_hoX, sg * curl[1] * 0.7 * k));
      if (!cupAvoid || !(inCup(p1) || inCup(p2) || inCup(p3))) break;
    }
  }
  const th = B[side + 'ThumbProximal'], ti = B[side + 'ThumbIntermediate'];
  if (th && ti && thumbAim && cupAvoid){
    /* 拇指瞄盏身外侧：盏轴 → 拇指根的水平方向上、半径 0.050（盏口 0.039 + 指厚）、盏腹偏上 */
    th.getWorldPosition(_clA);
    _clB.subVectors(_clA, cupAvoid); _clB.y = 0;
    if (_clB.lengthSq() < 1e-8) _clB.set(1, 0, 0);
    thumbAim.copy(cupAvoid).addScaledVector(_clB.normalize(), 0.050);
    thumbAim.y = cupAvoid.y + 0.032;                                 // 扶在盏腹偏上（瞄盏口会竖成"点赞"）
  }
  if (th && ti && thumbAim){
    /* 托盏：拇指不按指轴卷（实拍 ik5：那样拇指竖成"点赞"），而是最小旋转指向盏沿 —— 拇指搭在盏口上 */
    th.getWorldPosition(_clA); ti.getWorldPosition(_clB);
    _clB.sub(_clA).normalize();
    _clA.subVectors(thumbAim, _clA).normalize();
    _ikQ.setFromUnitVectors(_clB, _clA);
    _thQ.identity().slerp(_ikQ, thumbAimW);
    ikRotateWorld(th, _thQ);
  } else if (th){
    const sg = curlSigned(th, ti, _hoX, pn, curl[2] * wt);
    if (ti) ikRotateWorld(ti, _ikQ.setFromAxisAngle(_hoX, sg * curl[2] * 0.8 * wt));
  }
  return true;
}
const _clA = new THREE.Vector3(), _clB = new THREE.Vector3();
const FINGER_SEGS = ['Proximal', 'Intermediate', 'Distal'];
export function fingerReset(a, side){
  if (!a._fingerRest) a._fingerRest = {};
  const R = a._fingerRest, B = a.bones;
  for (let c = 0; c <= FINGER_CHAINS.length; c++){
    const n = side + (c < FINGER_CHAINS.length ? FINGER_CHAINS[c] : 'Thumb');
    for (let k = 0; k < 3; k++){
      const nm = n + FINGER_SEGS[k], b = B[nm];
      if (!b) continue;
      if (!R[nm]) R[nm] = (a.base[nm] || b.quaternion).clone();
      b.quaternion.copy(R[nm]);
    }
  }
  a._fingerTouched = true;
}
/* 绕世界轴 ax 卷 θ，并保证子骨朝掌心法线 pn 一侧移动；返回实际用的符号 ±1 */
function curlSigned(bone, child, ax, pn, th){
  if (!child || th < 1e-4){ ikRotateWorld(bone, _ikQ.setFromAxisAngle(ax, th)); return 1; }
  bone.getWorldPosition(_clA); child.getWorldPosition(_clB);
  const d0 = _clB.sub(_clA).dot(pn);
  ikRotateWorld(bone, _ikQ.setFromAxisAngle(ax, th));
  bone.getWorldPosition(_clA); child.getWorldPosition(_clB);
  if (_clB.sub(_clA).dot(pn) >= d0) return 1;
  ikRotateWorld(bone, _ikQ.setFromAxisAngle(ax, -2 * th));
  return -1;
}
const _hdF = new THREE.Vector3(), _hdL = new THREE.Vector3(), _hdP = new THREE.Vector3(), _hdT = new THREE.Vector3();
/* 把 bone 在世界里多转 q（世界系），写回局部四元数 */
function ikRotateWorld(bone, q){
  bone.getWorldQuaternion(_ikQw);
  bone.parent.getWorldQuaternion(_ikQp);
  _ikQw.premultiply(q);
  bone.quaternion.copy(_ikQp.invert().multiply(_ikQw));
  bone.updateMatrixWorld(true);
}
export function hallArmIK(a, side, wt, offer){
  const B = a.bones, up = B[side + 'UpperArm'], lo = B[side + 'LowerArm'], hd = B[side + 'Hand'];
  const th = B[side + 'UpperLeg'], kn = B[side + 'LowerLeg'], ch = B.Chest || B.Spine;
  if (!up || !lo || !hd || !th || !kn || !ch || wt < 1e-3) return;
  up.getWorldPosition(_ikS); lo.getWorldPosition(_ikE); hd.getWorldPosition(_ikW);
  th.getWorldPosition(_ikH); kn.getWorldPosition(_ikK); ch.getWorldPosition(_ikC);
  const l1 = _ikS.distanceTo(_ikE), l2 = _ikE.distanceTo(_ikW);
  const yw = a.holder.rotation.y;
  _ikF.set(Math.sin(yw), 0, Math.cos(yw));                       // 人物正前
  _ikO.subVectors(_ikS, _ikC).setY(0);                           // 外侧：肩相对胸口的水平方向（不靠左右轴约定）
  _ikO.addScaledVector(_ikF, -_ikO.dot(_ikF));
  if (_ikO.lengthSq() < 1e-8) return;
  _ikO.normalize();
  /* 目标腕位：大腿面 → 奉茶时向胸前过渡 */
  _ikT.copy(_ikH).lerp(_ikK, HALL_ARM_IK.along);
  _ikT.y += HALL_ARM_IK.up;
  _ikT.addScaledVector(_ikO, HALL_ARM_IK.out);
  if (offer > 1e-3){
    const of = HALL_ARM_IK.offer;
    _ikA.copy(_ikS).addScaledVector(_ikF, of[0]).addScaledVector(_ikO, -of[2]);
    _ikA.y += of[1];
    _ikT.lerp(_ikA, offer);
  }
  /* 两段 IK：肘位 */
  _ikN.subVectors(_ikT, _ikS);
  let d = _ikN.length();
  d = Math.min(Math.max(d, Math.abs(l1 - l2) + 1e-3), l1 + l2 - 1e-3);
  _ikN.normalize();
  const pl = HALL_ARM_IK.pole;
  _ikP.set(0, 0, 0).addScaledVector(_ikO, pl[0]).addScaledVector(_ikF, pl[1]);
  _ikP.y += pl[2];
  _ikP.addScaledVector(_ikN, -_ikP.dot(_ikN));
  if (_ikP.lengthSq() < 1e-8) return;
  _ikP.normalize();
  const ax = (l1 * l1 - l2 * l2 + d * d) / (2 * d), hh = Math.sqrt(Math.max(0, l1 * l1 - ax * ax));
  _ikB.copy(_ikS).addScaledVector(_ikN, ax).addScaledVector(_ikP, hh);   // 目标肘位
  _ikQ0.copy(up.quaternion); _ikQ1.copy(lo.quaternion);
  /* 上臂：S→E 转到 S→E' */
  _ikA.subVectors(_ikE, _ikS).normalize();
  _ikN.subVectors(_ikB, _ikS).normalize();
  ikRotateWorld(up, _ikQ.setFromUnitVectors(_ikA, _ikN));
  /* 前臂：E'→W 转到 E'→T */
  lo.getWorldPosition(_ikE); hd.getWorldPosition(_ikW);
  _ikA.subVectors(_ikW, _ikE).normalize();
  _ikN.subVectors(_ikT, _ikE).normalize();
  ikRotateWorld(lo, _ikQ.setFromUnitVectors(_ikA, _ikN));
  if (wt < 0.999){
    up.quaternion.copy(_ikQ0.slerp(up.quaternion, wt));
    lo.quaternion.copy(_ikQ1.slerp(lo.quaternion, wt));
    up.updateMatrixWorld(true);
  }
  /* 手掌：搭腿 = 指顺大腿往前略向下、掌心朝下（拇指朝内）；托盏 = 指朝前偏内略上、掌心朝上（拇指朝外） */
  _hdT.subVectors(_ikK, _ikH).normalize();                         // 大腿方向
  lo.getWorldPosition(_ikE); hd.getWorldPosition(_ikW);
  _hdF.subVectors(_ikW, _ikE).normalize().add(_hdT);
  _hdF.y -= 0.35; _hdF.normalize();
  _hdL.copy(_ikO);                                                  // "Index"侧（实为小指侧）朝外 ⇒ 掌心朝下
  _hdP.set(0, -1, 0);                                               // 掌心朝下
  if (offer > 1e-3){
    _ikA.copy(_ikF).multiplyScalar(0.75).addScaledVector(_ikO, -0.55); _ikA.y += 0.15; _ikA.normalize();
    _hdF.lerp(_ikA, offer).normalize();
    _ikA.copy(_ikO).negate();
    _hdL.lerp(_ikA, offer);
    if (_hdL.lengthSq() < 1e-6) _hdL.copy(_ikF);
    _hdL.normalize();
    _hdP.y = -1 + 2 * offer;
    if (Math.abs(_hdP.y) < 0.05) _hdP.y = 0.05;
  }
  _hdP.addScaledVector(_hdF, -_hdP.dot(_hdF)).normalize();
  const cu = HALL_ARM_IK.restCurl, cg = HALL_ARM_IK.gripCurl;
  _hdCurl[0] = cu[0] + (cg[0] - cu[0]) * offer;
  _hdCurl[1] = cu[1] + (cg[1] - cu[1]) * offer;
  _hdCurl[2] = cu[2] + (cg[2] - cu[2]) * offer;
  /* 盏的落点：掌心上方（盏底贴掌、往指尖方向 7cm）—— 供下面"茶盏跟手"取用；手掌绕腕心转，腕位不变，可先算 */
  thumbAim = null; thumbAimW = 0;
  if (offer > 1e-3){
    hd.getWorldPosition(_ikW);
    if (!a._gripPos) a._gripPos = new THREE.Vector3();
    /* 四改：盏心从"腕→指 7cm"退到掌心 5cm —— 7cm 正压在指根上，四指一卷就从盏身里穿出来 */
    a._gripPos.copy(_ikW).addScaledVector(_hdF, 0.05).addScaledVector(_hdP, 0.024);
    a._gripW = offer;
    _hdT.copy(a._gripPos).addScaledVector(_hdP, 0.048);              // 盏沿（盏高 0.046）；handOrient 里再推到外侧
    thumbAim = _hdT; thumbAimW = offer;
    if (offer > 0.5) cupAvoid = a._gripPos;                           // 盏已基本落到掌上才做防穿（之前盏还在半路）
  }
  handOrient(a, side, _hdF, _hdL, _hdP, _hdCurl, wt);
  thumbAim = null; cupAvoid = null;
}
const _hdCurl = [0, 0, 0];
export function armBaseXOf(){ return _armRelaxed ? _armRelaxed.x : -_armADK * _armAd; }
export function armBaseZOf(side){ const r = _armRelaxed; return r ? (side === 'Left' ? r.z : -r.z) : 0; }
/* 返回模块级三元组（左右各一份）：调用方只读、当帧用完即弃 —— 与原来"每次新数组"的读法等价。 */
export function handBaseOf(side){
  const r = _armRelaxed, L = side === 'Left', o = L ? _HB_L : _HB_R;
  if (r){ o[0] = r.hx; o[1] = L ? r.hy : -r.hy; o[2] = L ? r.hz : -r.hz; }
  else { o[0] = 0; o[1] = 0; o[2] = 0; }
  return o;
}

/* ── 踏面 2D XZ 空间三角形网格（2026-12-31 · P1 主线程零画质妥协优化）──────────
   真因：sampleFloorNear 原调 _rc.intersectObject(scene, true) 对整棵场景暴力求交
   （1.73M 静态 + 134K 软蒙皮 + 4.05M 实例化，过滤写在命中循环里），gwalk 阶段平均
   55.7ms/次，60 步耗 1.26s 导致帧率从 20fps 掉到 3.5fps 死亡螺旋。
   这里按射线 y∈[-3.4, 3.6]、竖直向下 (0,-1,0) 预建 1m 网格索引，过滤与 side 判据
   和 Three.js Raycaster 逐位等价（?floorgrid=0 退回原暴力射线做 A/B 对照）。 */
export const FLOOR_GRID_ON = (() => { try { return !/[?&]floorgrid=0(?:&|#|$)/.test(location.search); } catch { return true; } })();
const FG_MIN_X = -60, FG_MAX_X = 100, FG_MIN_Z = -50, FG_MAX_Z = 70, FG_CELL = 1.0;
const FG_NX = 160, FG_NZ = 120, FG_Y_LO = -3.4, FG_Y_HI = 3.6, FG_LARGE = 64;
const _fgIm = new THREE.Matrix4(), _fgWm = new THREE.Matrix4();
const _fgRc = new THREE.Raycaster(), _fgDown = new THREE.Vector3(0, -1, 0), _fgOrig = new THREE.Vector3(), _fgHits = [];
let _floorGrid = null, _floorGridSig = '';

function isFloorSkipBranch(o){
  return !!((o.name && (o.name.startsWith('actor_') || /^horse/i.test(o.name))) || (o.userData && o.userData.poseName));
}
function floorGridMatSkip(m){
  return !!(m && (m.transparent || m.opacity < 0.9 || m.depthWrite === false));
}
function floorSideOf(mat){
  return mat && mat.side !== undefined ? mat.side : THREE.FrontSide;
}
function pushTriWorld(pos, a, b, c, e, detSign, side, tris, bounds){
  let x = pos.getX(a), y = pos.getY(a), z = pos.getZ(a);
  const ax = e[0]*x + e[4]*y + e[8]*z + e[12];
  const ay = e[1]*x + e[5]*y + e[9]*z + e[13];
  const az = e[2]*x + e[6]*y + e[10]*z + e[14];
  x = pos.getX(b); y = pos.getY(b); z = pos.getZ(b);
  const bx = e[0]*x + e[4]*y + e[8]*z + e[12];
  const by = e[1]*x + e[5]*y + e[9]*z + e[13];
  const bz = e[2]*x + e[6]*y + e[10]*z + e[14];
  x = pos.getX(c); y = pos.getY(c); z = pos.getZ(c);
  const cx = e[0]*x + e[4]*y + e[8]*z + e[12];
  const cy = e[1]*x + e[5]*y + e[9]*z + e[13];
  const cz = e[2]*x + e[6]*y + e[10]*z + e[14];
  const yLo = Math.min(ay, by, cy), yHi = Math.max(ay, by, cy);
  if (yLo > FG_Y_HI + 0.05 || yHi < FG_Y_LO - 0.05) return;
  const xLo = Math.min(ax, bx, cx), xHi = Math.max(ax, bx, cx);
  const zLo = Math.min(az, bz, cz), zHi = Math.max(az, bz, cz);
  if (xHi < FG_MIN_X || xLo > FG_MAX_X || zHi < FG_MIN_Z || zLo > FG_MAX_Z) return;
  const e1x = bx - ax, e1z = bz - az, e2x = cx - ax, e2z = cz - az;
  const ny = e1z * e2x - e1x * e2z;
  if (Math.abs(ny) <= 1e-10) return;
  if (side === THREE.FrontSide){ if (ny * detSign <= 0) return; }
  else if (side === THREE.BackSide){ if (ny * detSign >= 0) return; }
  tris.push(ax, ay, az, e1x, by - ay, e1z, e2x, cy - ay, e2z, -1 / ny);
  bounds.push(xLo, xHi, zLo, zHi);
}
function floorCellX(v){ return Math.max(0, Math.min(FG_NX - 1, Math.floor((v - FG_MIN_X) / FG_CELL))); }
function floorCellZ(v){ return Math.max(0, Math.min(FG_NZ - 1, Math.floor((v - FG_MIN_Z) / FG_CELL))); }
function pushFloorMeshTris(o, tris, bounds, largeMeshes){
  const g = o.geometry, pos = g && g.attributes && g.attributes.position;
  if (!pos || (o.isInstancedMesh && o.count > 100)) return;
  const hm = o.material;
  if (Array.isArray(hm) ? hm.some(floorGridMatSkip) : floorGridMatSkip(hm)) return;
  const ix = g.index, count = ix ? ix.count : pos.count;
  const isArr = Array.isArray(hm), groups = isArr && g.groups && g.groups.length ? g.groups : null;
  const defSide = isArr ? floorSideOf(hm[0]) : floorSideOf(hm);
  const startTri = bounds.length / 4;
  const emit = (mat, side, s0, s1) => {
    const e = mat.elements, ds = mat.determinant() < 0 ? -1 : 1;
    const end = Math.min(count, s1);
    for (let i = s0; i + 2 < end; i += 3){
      const a = ix ? ix.getX(i) : i, b = ix ? ix.getX(i + 1) : i + 1, c = ix ? ix.getX(i + 2) : i + 2;
      pushTriWorld(pos, a, b, c, e, ds, side, tris, bounds);
    }
  };
  const nInst = o.isInstancedMesh ? o.count : 1;
  for (let k = 0; k < nInst; k++){
    const mat = o.isInstancedMesh ? (o.getMatrixAt(k, _fgIm), _fgWm.multiplyMatrices(o.matrixWorld, _fgIm)) : o.matrixWorld;
    if (groups) for (let gi = 0; gi < groups.length; gi++){
      const gr = groups[gi];
      emit(mat, floorSideOf(hm[gr.materialIndex]), gr.start, gr.start + gr.count);
    } else emit(mat, defSide, 0, count);
  }
  if (!o.isInstancedMesh && count / 3 <= 32){
    const endTri = bounds.length / 4;
    for (let t = startTri; t < endTri; t++){
      const bo = t * 4;
      const span = (floorCellX(bounds[bo + 1]) - floorCellX(bounds[bo]) + 1) * (floorCellZ(bounds[bo + 3]) - floorCellZ(bounds[bo + 2]) + 1);
      if (span > FG_LARGE){ tris.length = startTri * 10; bounds.length = startTri * 4; largeMeshes.push(o); return; }
    }
  }
}
function collectFloorTris(o, tris, bounds, largeMeshes){
  if (!o || o.visible === false || isFloorSkipBranch(o)) return;
  if (o.isMesh) pushFloorMeshTris(o, tris, bounds, largeMeshes);
  const ch = o.children;
  for (let i = 0; i < ch.length; i++) collectFloorTris(ch[i], tris, bounds, largeMeshes);
}
function floorGridSignature(root){
  let s = (HOOKS.floorGridRev || 0) + ':' + root.children.length;
  for (let i = 0; i < root.children.length; i++){
    const c = root.children[i];
    if (c.isGroup || c.name === 'world') s += '|' + c.children.length;
  }
  return s;
}
function buildFloorGrid(root){
  root.updateMatrixWorld();
  const tris = [], bounds = [], largeMeshes = [];
  collectFloorTris(root, tris, bounds, largeMeshes);
  const nTri = bounds.length / 4, nCell = FG_NX * FG_NZ;
  const counts = new Int32Array(nCell), large = [];
  for (let t = 0; t < nTri; t++){
    const o = t * 4, x0 = floorCellX(bounds[o]), x1 = floorCellX(bounds[o + 1]), z0 = floorCellZ(bounds[o + 2]), z1 = floorCellZ(bounds[o + 3]);
    if ((x1 - x0 + 1) * (z1 - z0 + 1) > FG_LARGE){ large.push(t); continue; }
    for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) counts[z * FG_NX + x]++;
  }
  const cellOffset = new Int32Array(nCell + 1);
  for (let i = 0; i < nCell; i++) cellOffset[i + 1] = cellOffset[i] + counts[i];
  const cellTris = new Int32Array(cellOffset[nCell]);
  const write = new Int32Array(cellOffset.subarray(0, nCell));
  for (let t = 0; t < nTri; t++){
    const o = t * 4, x0 = floorCellX(bounds[o]), x1 = floorCellX(bounds[o + 1]), z0 = floorCellZ(bounds[o + 2]), z1 = floorCellZ(bounds[o + 3]);
    if ((x1 - x0 + 1) * (z1 - z0 + 1) > FG_LARGE) continue;
    for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++){
      const ci = z * FG_NX + x;
      cellTris[write[ci]++] = t;
    }
  }
  return { tris: new Float64Array(tris), cellOffset, cellTris, largeTris: new Int32Array(large), largeMeshes, nTri };
}
function recordFloorY(y, loLim, upLim, nearY, acc){
  if (y > FG_Y_HI || y < FG_Y_LO) return;
  if (y >= loLim && y <= upLim && (acc.hi === null || y > acc.hi)) acc.hi = y;
  const d = Math.abs(y - nearY);
  if (d < acc.nd){ acc.nd = d; acc.near = y; }
}
function testFloorTri(tris, ti, x, z, loLim, upLim, nearY, acc){
  const o = ti * 10;
  const dx = x - tris[o], dz = z - tris[o + 2], invD = tris[o + 9];
  const u = (dx * tris[o + 8] - dz * tris[o + 6]) * invD;
  if (u < 0 || u > 1) return;
  const v = (tris[o + 3] * dz - tris[o + 5] * dx) * invD;
  if (v < 0 || u + v > 1) return;
  recordFloorY(tris[o + 1] + u * tris[o + 4] + v * tris[o + 7], loLim, upLim, nearY, acc);
}
const _fgAcc = { hi: null, near: null, nd: Infinity };
export function sampleFloorNearFast(root, x, z, nearY, stepUp){
  const sig = floorGridSignature(root);
  if (!_floorGrid || sig !== _floorGridSig){ _floorGrid = buildFloorGrid(root); _floorGridSig = sig; }
  const g = _floorGrid, tris = g.tris, upLim = nearY + (stepUp || 0.42), loLim = nearY - 0.60;
  _fgAcc.hi = null; _fgAcc.near = null; _fgAcc.nd = Infinity;
  if (g.largeMeshes.length){
    _fgRc.set(_fgOrig.set(x, FG_Y_HI, z), _fgDown); _fgRc.far = FG_Y_HI - FG_Y_LO;
    _fgHits.length = 0;
    _fgRc.intersectObjects(g.largeMeshes, false, _fgHits);
    for (let i = 0; i < _fgHits.length; i++) recordFloorY(_fgHits[i].point.y, loLim, upLim, nearY, _fgAcc);
  }
  const lg = g.largeTris;
  for (let i = 0; i < lg.length; i++) testFloorTri(tris, lg[i], x, z, loLim, upLim, nearY, _fgAcc);
  const ix = Math.floor((x - FG_MIN_X) / FG_CELL), iz = Math.floor((z - FG_MIN_Z) / FG_CELL);
  if (ix >= 0 && ix < FG_NX && iz >= 0 && iz < FG_NZ){
    const ci = iz * FG_NX + ix, s0 = g.cellOffset[ci], s1 = g.cellOffset[ci + 1], ct = g.cellTris;
    for (let i = s0; i < s1; i++) testFloorTri(tris, ct[i], x, z, loLim, upLim, nearY, _fgAcc);
  }
  return _fgAcc.hi !== null ? _fgAcc.hi : _fgAcc.near;
}
