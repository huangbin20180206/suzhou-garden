// 16w-actor-pose-actions.js — advance() 动作/道具 helper 段（单向依赖叶子模块）。
import { KNEEL } from './16m-actor-pose.js';
import { updateGroomBelt } from './16d-actor-finish.js';
import { TEA_CUP_FWD, _cupV, BRUSH, _brV, _brE, _brQ, _brQ2, _brZ, SCROLL, _scL, _scR, _scC, _scX, _scF, _scY, _scZ, _scM, _scQ, _scQ2, HAY_ARM, _hyE, _hyQ2, _hyY, _hyF, _hyQ } from './16a-actor-props.js';
import { _SB, hallArmIK, fingerReset } from './16c-actor-ik.js';


import { _t } from './16g-actor-swing.js';



import { RITE } from './16n-actor-visit.js';


function skirtIdent(v){ return v; }
export function advanceSkirt(a, q, cs, k, st2, w, p, sw){
if (a.skirt.length){
  const twoSeg = !!a.skirt[0].b;
  /* 两种坐姿各自压缩裙长、径向撑开；互斥 ⇒ 两段的系数相乘就等于取其一。
     跪坐髋到地 0.46（裙长要压到 0.55）、坐凳 0.54（压到 0.60）。 */
  const sq = twoSeg ? Math.sqrt : skirtIdent;   // 原为每帧闭包；Math.sqrt 与恒等两选一，结果逐位相同
  /* 2026-10-27：走路时裙摆**跟着腿走**。
     原先 6 片共用同一个角度（整条裙子像钟摆前后晃），摆出去的那条腿会从裙下钻出来
     —— 实测客人走路时右小腿/鞋从袍摆缺口露出约 0.2m（outputs/_diag/pose-qa/guest-feet.png，
     放大后能看到一条肉色的小腿）。改成：每片按它所在的那一侧跟着**同侧腿**的相位摆，
     前片跟得多、后片跟得少；同时裙摆加长 5%、放宽 8%（长袍走路本来就会被腿撑开）。 */
  const lenE = (1 + (sq(KNEEL.skirtLen) - 1) * k) * (1 + (sq(cs.skirtLen) - 1) * st2) * (1 + 0.05 * w);
  /* ⚠️ 2026-10-29 第三次加大走路时的撑开量：0.22 → 0.30。
     量的结果（outputs/_diag/body-2026-10-29：160 帧走姿、511 个"腿 vs 裙摆"样本）：
     **60% 的样本里小腿比最近的裙摆点还靠后，最深 0.106m** —— 也就是老黄看到的
     "袍背小腿位置穿模、露出黑影"（那不是影子，是深色**绑腿/鞋**从袍面里顶出来）。
     腿摆是 ±amp·L（≈0.20m），裙摆原来只跟到 0.76×amp ⇒ 差出来的那 5~10cm 就是窗口。 */
  const radE = (1 + (KNEEL.skirtRad - 1) * k) * (1 + (cs.skirtRad - 1) * st2) * (1 + 0.30 * w);
  /* 下段的翻转方向：跪坐 0.96（几乎对折回去）、坐凳 1.00（回到竖直、垂在膝前）
     ⚠️ 2026-10-29 试过"走路时让下段只回摆三成（swap→0.30）"，量出来**没有差别**
        （CPU 蒙皮逐顶点：最深顶出 4.4cm → 3.9cm，属相位噪声），但它会让下摆真的
        荡起来、把袍背的开衩撕得更开（出图里那道黑缝更高）⇒ **撤回**，保持原口径。
        这一条的真因见上面对 sway 的注释：能加的力臂只有髋→膝那 0.4m，
        再往上加只能换"改裙骨权重 / 改抬腿幅度"，不是调系数能解决的。 */
  const swap = k + st2 > 1e-4 ? (k * KNEEL.kneeSwap + st2 * cs.kneeSwap) / (k + st2) : 1;
  for (const sk of a.skirt){
    const front = Math.cos(sk.ang);                       // 0° = 正前 ⇒ 1
    const legSw = Math.sin(sk.ang) >= 0 ? sw : -sw;        // 跟同侧的腿（Left=+amp·sw）
    /* ⚠️ 2026-10-28 老黄："主人走路时脚和长袍有穿模"。量出来的真因是**后片几乎不摆**：
       原式 (0.55 + 0.45·front) 在后片（front=−1）只剩 **0.10 倍** ⇒ 摆动 0.03rad，
       而腿在同一时刻往后摆 0.27rad、脚在髋下 0.85m 处要挪 0.23m ⇒ 后腿直接把袍面顶穿
       （出图里那只黑鞋是从蓝袍背面戳出来的）。改成 (0.78 + 0.22·front)：
       前片 1.0、后片 0.56，前后都跟着腿走；总系数 1.35 让摆幅略大于腿摆幅。
       ⚠️ 2026-10-29 老黄再报"袍背小腿位置穿模、黑影，右脚比左脚明显"。
          换了正确的量法（outputs/_diag/skirt-skin-2026-10-29：CPU 蒙皮逐顶点、按
          主导骨分"腿/裙摆"、按 (x,y) 分箱比 z）才看清：**残余只有 1 个顶点、4.4cm**
          （在鞋后跟那一角），并不是"一大块黑"。把它压到 3.9cm 靠的是这两处：
          后片权重 0.56→0.88（(0.94+0.06·front)）、总系数 1.35→1.44、走路径向
          1.22→1.30（见 radE）。再往上加没有意义 —— 两段裙的下段按 −th 回摆、
          能加的力臂只有髋→膝 0.4m，而脚同一时刻要走 0.24m（实测把下段改成只回摆
          三成也几乎不变）。要根治得改裙骨权重或抬腿幅度，不在这条式子上了。 */
    /* 侧片少跟（2026-10-30 第 0 周热修"裙摆不再侧翻"）：±号按 sin(ang) 分边 ⇒
       两片侧片互为**反相**，而 10-28 之后它们的跟随权重被提到 0.94（几乎全幅）——
       三片向前、一片向后的下摆每步拧一次，走起来读作"裙摆往一边翻"。
       修法只动侧片：系数乘 (1 − 0.45·(1−|front|))，前/后片（|front|≈1）**原样保留**
       （0.94±0.06·front 是 10-29 按袍背穿模实测定的数，不能动），侧片压到 0.55 倍
       —— 侧片本来只该给腿让位，不需要跟着腿前后荡。 */
    const panelW = (0.94 + 0.06 * front) * (1 - 0.45 * (1 - Math.abs(front)));
    const sway = w * a.amp * 1.44 * legSw * panelW;
    /* 跪坐：前襟整片前翻（0.55+0.55·front）。
       坐凳：前襟要**压在平放的大腿上**（1.0·front），后片只轻带一点（0.18）——
             后片跟着前翻会让裙摆从凳子背后翘起来，读成"裙子掀了"。
       ⚠️ 2026-11-02 老黄："主客坐下后跟座椅穿模"。侧片（front≈0）原来只掀 0.18，
          坐进太师椅时两片侧摆笔直垂到座面以下，正好**穿过扶手与椅腿**（出图
          outputs/_diag/hall-sit/host-side.png：一片蓝布从扶手外侧垂到地面）。
          椅子内宽只有 0.52m，靠收窄裙摆救不回来（人坐下后袍宽本来就有 0.6+），
          只能让侧片也抬到大腿高度：补 0.45·(1−|front|)，侧片 0.18→0.63，
          前片仍是 1.18、后片仍是 0.18 —— 前襟压腿、后片贴椅背的口径都不变。
          ⚠️ 这个量走 `cs.sideLift`（只有 HALL_SIT 填），**不能写死常数**：
             写死会让石桌对弈那两位的侧摆也一起抬起来（重播基线立刻报出差异）。 */
    const th = sway
      - k * KNEEL.lift * (0.55 + 0.55 * front)
      - st2 * cs.lift * (0.18 + 1.00 * Math.max(0, front) + (cs.sideLift || 0) * (1 - Math.abs(front)));
    const ba = a.bones[sk.a], ra = a.base[sk.a];
    if (ba && ra){
      q.setFromAxisAngle(sk.axis, th);
      ba.quaternion.copy(ra).multiply(q);
      ba.scale.set(radE, lenE, radE);
    }
    if (sk.b){
      const bb2 = a.bones[sk.b], rb = a.base[sk.b];
      if (bb2 && rb){
        q.setFromAxisAngle(sk.axis, -th * swap);
        bb2.quaternion.copy(rb).multiply(q);
        /* 2026-12-10 太师椅"袍摆穿座板"（seat-edge 边段实测：主人 1400+ 条、客人 700+ 条三角边
           横穿座板，几乎全是 Skirt*b 下段）：侧片/后片的下段从髋下**竖直垂穿座面**。真布料会被
           臀部压在座面上、堆在身后，所以坐太师椅时把侧/后片的下段按 hemTuck 收短
           （前片 front≥0.5 不收，仍盖过膝头垂到小腿；侧片收一半；后片全收）。只有 HALL_SIT 填，
           石桌鼓凳/车厢等其它坐姿不受影响（重播基线可证）。 */
        const tuckW = cs.hemTuck ? st2 * Math.min(1, Math.max(0, 0.5 - front)) : 0;
        const lenB = lenE * (1 - (1 - (cs.hemTuck || 1)) * tuckW);
        bb2.scale.set(radE, lenB, radE);
      }
    }
  }
}
}
export function advancePropRite(a, o, st2){
/* 号衣腰带跟髋骨（同下面几件道具：先刷一次矩阵再摆） */
if (a.belt) updateGroomBelt(a);
/* 礼仪·奉茶：书童手里那只盏（同主人茶盏的摆法：腕 + 正前 TEA_CUP_FWD+5cm、上 7cm，姿态恒竖直） */
if (a.riteCup){
const wr = a.bones.RightHand;
a.riteCup.visible = !!a.riteCupOn && !!wr;
if (a.riteCupOn && wr){
  a.holder.updateMatrixWorld(true);
  wr.getWorldPosition(_cupV);
  const yw = a.holder.rotation.y;
  _cupV.x += Math.sin(yw) * (TEA_CUP_FWD + 0.05);
  _cupV.z += Math.cos(yw) * (TEA_CUP_FWD + 0.05);
  _cupV.y += 0.07;
  a.holder.worldToLocal(_cupV);
  a.riteCup.position.copy(_cupV);
}
}
/* 礼仪·接马：左手拎桶（桶口在腕下 2cm）；放桶时从手里线性落到地上的放置点 */
if (a.riteBucket){
const wl = a.bones.LeftHand;
if (wl){
  a.holder.updateMatrixWorld(true);
  wl.getWorldPosition(_cupV);
  _cupV.y -= 0.28;
  const u = a.riteBucketU || 0;
  if (u > 0 && RITE.bucketPt){
    _cupV.x += (RITE.bucketPt[0] - _cupV.x) * u;
    _cupV.z += (RITE.bucketPt[1] - _cupV.z) * u;
    _cupV.y += (RITE.bucketY - _cupV.y) * u;
  }
  a.riteBucket.position.copy(_cupV);
  a.riteBucket.rotation.y = a.yaw;
}
}
/* 正堂端坐手臂 IK（见 hallArmIK）：只管主客在堂上坐着、手里没卷轴的时候
 ⚠️ 2026-12-10 复核修：原来还要求 `a.seatY !== undefined`，而 'sit'→'rise' 那一帧
    seatY 被清空（见 tickVisit 的 rise 分支）⇒ IK 一刀切断，手臂从 IK 姿态瞬跳回
    SIT_ARM 欧拉姿态，实测四只手腕同帧跳 6~8cm。而这个条件本来就是多余的：
    hallArmIK 的权重 `wt = st2` 已经在做"坐→站"的 slerp 淡出，seatY 只是把淡出掐死。
    （石桌对弈的 go1/go2 本来就靠 `!o.go` 排除，与 seatY 无关。） */
a._hallIK = false;
if ((a.def.id === 'scholar' || a.def.id === 'guest') && !a.ride && !a.trip && st2 > 1e-3
  && !(a.scrollW > 0.001) && !o.qin && !o.go){
a.holder.updateMatrixWorld(true);
const ow = a.offerW || 0, sipBusy = (a.sipW || 0) > 0.001 && ow < 1e-3;
a._gripW = 0;
a._hallIK = true;
hallArmIK(a, 'Left', st2, 0);
if (!sipBusy) hallArmIK(a, 'Right', Math.max(st2, ow > 1e-3 ? 1 : 0), ow > 1e-3 ? Math.min(1, ow / 0.88) : 0);
}
if (!a._hallIK && a._fingerTouched){
fingerReset(a, 'Left'); fingerReset(a, 'Right');
a._fingerTouched = false;
}
}
export function advancePropCupBrush(a, o){
/* 茶盏跟手：位置 = 腕 + 人物正前方 9cm + 上 2cm（摆到袖口之外，否则被长袖吞掉），
 姿态恒竖直（盏里的水面不斜）。
 ⚠️ 必须先 updateMatrixWorld —— 上面刚写完骨骼四元数，矩阵还是上一帧的
    （不刷就会"盏比手慢一帧"，抬盏那段最明显）。 */
if (a.cup){
const wr = a.bones.RightHand;
/* 捧卷轴时盏收起来（两种手位互斥；不收起会"两手捧着卷轴、腕上还挂着盏"） */
/* 捧卷时盏收起来：手里不能同时有卷轴和茶盏；
   ⭐ 但**迎客举盏（S4）例外** —— 那时卷轴已经收进袖里（scrollW=0），
   手里只有盏，必须让它露出来，否则"奉茶"只有手没有盏。 */
a.cup.visible = a.def.idle.tea ? (!o.scroll || a.scrollPhase === 2 || (a.offerW || 0) > 0.001)
  : (a.offerW || 0) > 0.001;                 // 客人没有自饮那套：盏只在堂上举盏时出现（四改）
if (wr){
  a.holder.updateMatrixWorld(true);
  wr.getWorldPosition(_cupV);
  const yw = a.holder.rotation.y;
  /* 自己喝茶时盏贴近腕口（9cm）；**奉茶（offerW）时再往前 +5cm、往上 +5cm** ——
     否则盏正好落在袖口里，画面上只看到一截白袖子、读不出"端着一盏茶"
     （实测：world 手腕 (−1.26,1.944,−13.30) 与盏 (−1.27,1.96,−13.21) 只差 9cm）。
     这套骨架没有前臂旋前，掌心朝不了上，所以只能靠"把盏推离袖口"来让它露出来。 */
  const ow = a.offerW || 0;
  _cupV.x += Math.sin(yw) * (TEA_CUP_FWD + 0.05 * ow);
  _cupV.z += Math.cos(yw) * (TEA_CUP_FWD + 0.05 * ow);
  _cupV.y += 0.02 + 0.05 * ow;
  /* 堂上托盏（hallArmIK 写的 _gripPos）：盏底直接落在掌心上，不再"腕前推 14cm 悬空" */
  const gw = (a.seatY !== undefined && a._gripPos) ? (a._gripW || 0) : 0;
  if (gw > 1e-3) _cupV.lerp(a._gripPos, Math.min(1, gw / 0.5));
  a.holder.worldToLocal(_cupV);
  a.cup.position.copy(_cupV);
}
}
/* 刷子跟手：位置 = 腕 + 前臂方向 10cm；朝向 = 前臂方向（局部 +Z 指出去）
 ⇒ 刷面正对马身、随肘/腕一起动。同一帧里刷完骨骼才摆，理由同茶盏。 */
if (a.brush){
const wr = a.bones.RightHand, el = a.bones.RightLowerArm;
const show = a.brushW > 0.04 && !!wr && !!el;
a.brush.visible = show;
if (show){
  a.holder.updateMatrixWorld(true);
  wr.getWorldPosition(_brV);
  el.getWorldPosition(_brE);
  _brV.sub(_brE);
  if (_brV.lengthSq() < 1e-8) _brV.set(1, 0, 0);
  _brV.normalize();                        // 前臂方向（世界）
  wr.getWorldPosition(_brE).addScaledVector(_brV, BRUSH.fwd);
  a.holder.worldToLocal(_brE);
  a.brush.position.copy(_brE);
  a.holder.getWorldQuaternion(_brQ2).invert();
  _brQ.setFromUnitVectors(_brZ, _brV).premultiply(_brQ2);
  a.brush.quaternion.copy(_brQ);
}
}
}
export function advancePropScrollHay(a){
/* 卷轴跟手：位置 = 两腕中点，X 轴 = 左腕→右腕，法线 = 前上方（纸面上仰 24°）。
 与茶盏/马刷同一条：先刷骨骼矩阵、再摆道具（否则道具比手慢一帧）。
 宽度按**实测手距**缩放（反解出的两手相距 0.268m ≠ 目标 0.31m），
 这样两端木轴始终落在两只手掌心里。 */
if (a.scroll){
const wl = a.bones.LeftHand, wr2 = a.bones.RightHand;
const show = a.scrollW > 0.04 && !!wl && !!wr2;
a.scroll.visible = show;
if (show){
  a.holder.updateMatrixWorld(true);
  wl.getWorldPosition(_scL);
  wr2.getWorldPosition(_scR);
  _scC.copy(_scL).add(_scR).multiplyScalar(0.5);
  _scX.copy(_scR).sub(_scL);
  const spanW = Math.max(0.02, _scX.length());
  _scX.multiplyScalar(1 / spanW);
  const yw2 = a.holder.rotation.y;
  _scF.set(Math.sin(yw2), 0, Math.cos(yw2));                 // 人物正前（世界）
  _scY.set(0, Math.cos(SCROLL.tilt), 0).addScaledVector(_scF, -Math.sin(SCROLL.tilt));
  _scY.addScaledVector(_scX, -_scX.dot(_scY)).normalize();   // 与 X 正交（纸面才不平）
  _scZ.crossVectors(_scX, _scY).normalize();
  a.holder.worldToLocal(_scC);
  a.scroll.position.copy(_scC);
  _scM.makeBasis(_scX, _scY, _scZ);
  _scQ.setFromRotationMatrix(_scM);
  a.holder.getWorldQuaternion(_scQ2).invert();
  a.scroll.quaternion.copy(_scQ).premultiply(_scQ2);
  a.scroll.scale.set(Math.min(SCROLL.fwdMax, Math.max(SCROLL.fwdMin, spanW / SCROLL.span)), 1, 1);
}
}
/* 草把跟手：**竖直**立在左手里（位置 = 腕位 + 上 5cm，朝向 = 世界上方 + 轻靠向身体），
 不跟前臂方向 —— 垂手时前臂朝下，跟它走草把就朝地了。
 同茶盏/马刷/卷轴：先刷骨骼矩阵再摆道具。 */
if (a.hay){
const wl = a.bones.LeftHand;
// ④ 马夫驾车时手握缰绳，不应再抱着草料（VISCAR 驾车段 + 任何 ride 状态）
const driving = !!a.ride || (a.tieW && a.tieW > 0.05) || (a.coachW && a.coachW > 0.05);
a.hay.visible = !!wl && !driving && a.hayHeld;
if (wl){
  a.holder.updateMatrixWorld(true);
  wl.getWorldPosition(_hyE);
  const feeding = a.chore === 'feed';
  _hyE.y += feeding ? HAY_ARM.up : 0.05;
  const yw2 = a.holder.rotation.y;
  const out = feeding ? HAY_ARM.out : 0.10;
  _hyE.x += Math.sin(yw2) * out;
  _hyE.z += Math.cos(yw2) * out;
  a.holder.worldToLocal(_hyE);
  a.hay.position.copy(_hyE);
  _hyQ2.setFromAxisAngle(_hyY, yw2).invert();
  if (feeding){
    /* 喂草时草梢朝马嘴斜伸（略向下），不再竖着塞进马颈。
       站位/手位按实测口鼻定位，草梢停在嘴前；路上拿草仍保持竖直。 */
    _hyF.set(Math.sin(yw2) * 0.94, -0.34, Math.cos(yw2) * 0.94).normalize();
    _hyF.applyQuaternion(_hyQ2);
    a.hay.quaternion.setFromUnitVectors(_hyY, _hyF);
  } else {
    _hyF.set(Math.sin(yw2), 0, Math.cos(yw2));
    _hyQ.setFromAxisAngle(_hyF, -HAY_ARM.lean);
    a.hay.quaternion.copy(_hyQ2).multiply(_hyQ);
  }
}
}
}
export function advanceProps(a, dt, o, st2){
  advancePropRite(a, o, st2);
  advancePropCupBrush(a, o);
  advancePropScrollHay(a);
}
export function advanceWavePose(a, o, ww, relaxed, armBaseX, armBaseZ, handBase, _t, WAVE, _SB, setSArg, WAVE_FINGERS){
if (ww > 0.001){
      const sw2 = Math.sin(_t * WAVE.freq) * ww;
      const hbR = handBase('Right');
      const exB = relaxed ? relaxed.ex : 0;
      (_SB[0] = armBaseX() * (1 - ww) + WAVE.sx * ww, _SB[1] = 0, _SB[2] = armBaseZ('Right') * (1 - ww) + (WAVE.sz + WAVE.ampZ * sw2) * ww, setSArg('RightUpperArm'));
      (_SB[0] = exB * (1 - ww) + (WAVE.ex + WAVE.ampY * sw2) * ww, _SB[1] = 0, _SB[2] = 0, setSArg('RightLowerArm'));
      (_SB[0] = hbR[0] * (1 - ww) + WAVE.hz * ww, _SB[1] = hbR[1] * (1 - ww), _SB[2] = hbR[2] * (1 - ww), setSArg('RightHand'));
      /* 手掌摊开（垂手基准是半握）：挥手要能看出是一只张开的手 */
      for (let i = 0; i < WAVE_FINGERS.length; i++){      // 表已提到模块级（原每帧新建 7 个数组 + 拼串）
        const f = WAVE_FINGERS[i];
        (_SB[0] = f[1] + (f[2] - f[1]) * ww, _SB[1] = 0, _SB[2] = 0, setSArg(f[0]));
      }
    }
}
export function advanceBowPose(a, o, bw, relaxed, armBaseX, armBaseZ, handBase, BOWArg, _SB, setSArg, SIDESArg, _BN){
if (bw > 0.001){
      const L = BOWArg.L, Rr = BOWArg.R, wb = bw;
      const hbL = handBase('Left'), hbR = handBase('Right');
      const exB = relaxed ? relaxed.ex : 0;
      (_SB[0] = armBaseX() * (1 - wb) + L.sx * wb, _SB[1] = L.sy * wb, _SB[2] = armBaseZ('Left') * (1 - wb) + L.sz * wb, setSArg('LeftUpperArm'));
      (_SB[0] = armBaseX() * (1 - wb) + Rr.sx * wb, _SB[1] = Rr.sy * wb, _SB[2] = armBaseZ('Right') * (1 - wb) + Rr.sz * wb, setSArg('RightUpperArm'));
      (_SB[0] = BOWArg.ex * wb + exB * (1 - wb), _SB[1] = 0, _SB[2] = 0, setSArg('LeftLowerArm'));
      (_SB[0] = BOWArg.ex * wb + exB * (1 - wb), _SB[1] = 0, _SB[2] = 0, setSArg('RightLowerArm'));
      (_SB[0] = BOWArg.hand * wb + hbL[0] * (1 - wb), _SB[1] = hbL[1] * (1 - wb), _SB[2] = hbL[2] * (1 - wb), setSArg('LeftHand'));
      (_SB[0] = BOWArg.hand * wb + hbR[0] * (1 - wb), _SB[1] = hbR[1] * (1 - wb), _SB[2] = hbR[2] * (1 - wb), setSArg('RightHand'));
      /* 手指并拢虚握：拱手读的是"两只袖子并在一起"，指节只做"收"不张开 */
      for (const sd of SIDESArg){
        (_SB[0] = BOWArg.curl * wb, _SB[1] = 0, _SB[2] = 0, setSArg(_BN[sd].IndexProximal));
        (_SB[0] = BOWArg.curl * wb, _SB[1] = 0, _SB[2] = 0, setSArg(_BN[sd].MiddleProximal));
        (_SB[0] = BOWArg.mid * wb, _SB[1] = 0, _SB[2] = 0, setSArg(_BN[sd].IndexIntermediate));
        (_SB[0] = BOWArg.mid * wb, _SB[1] = 0, _SB[2] = 0, setSArg(_BN[sd].MiddleIntermediate));
        (_SB[0] = BOWArg.thumb * wb, _SB[1] = 0, _SB[2] = 0, setSArg(_BN[sd].ThumbProximal));
        (_SB[0] = BOWArg.thumb * 0.9 * wb, _SB[1] = 0, _SB[2] = 0, setSArg(_BN[sd].ThumbIntermediate));
        (_SB[0] = BOWArg.thumb * 0.6 * wb, _SB[1] = 0, _SB[2] = 0, setSArg(_BN[sd].ThumbDistal));
      }
    }
}
export function advanceGoPose(a, dt, o, st2, GO_ARMArg, detArg, SIDESArg, _SB, setSArg, _BN){
if (o.go && st2 > 0.2){
      const A = GO_ARMArg[o.go] || GO_ARMArg.go1;
      a.placeWait -= dt;
      if (a.placeWait <= 0 && a.placeT <= 0){
        a.placeT = 1e-4;
        a.placeWait = o.placeEvery[0] + (o.placeEvery[1] - o.placeEvery[0]) * detArg(a.placeN++ + a.phase * 7.3);
      }
      let place = 0;
      if (a.placeT > 0){
        a.placeT += dt;
        const u = Math.min(1, a.placeT / 1.4);
        place = Math.sin(u * Math.PI);          // 0→1→0
        if (u >= 1) a.placeT = 0;
      }
      for (const side of SIDESArg){
        const P = A[side];
        if (!P) continue;
        const d = P.place ? place : 0;
        (_SB[0] = P.sx - 0.05 * d, _SB[1] = P.sy, _SB[2] = P.sz, setSArg(_BN[side].UpperArm));
        (_SB[0] = P.ex + 0.10 * d, _SB[1] = 0, _SB[2] = 0, setSArg(_BN[side].LowerArm));
        (_SB[0] = P.hx - 0.20 * d, _SB[1] = P.hy, _SB[2] = P.hz, setSArg(_BN[side].Hand));
        (_SB[0] = P.curl - 0.18 * d, _SB[1] = 0, _SB[2] = 0, setSArg(_BN[side].IndexProximal));
        (_SB[0] = P.curl - 0.18 * d, _SB[1] = 0, _SB[2] = 0, setSArg(_BN[side].MiddleProximal));
        (_SB[0] = P.mid, _SB[1] = 0, _SB[2] = 0, setSArg(_BN[side].IndexIntermediate));
        (_SB[0] = P.mid, _SB[1] = 0, _SB[2] = 0, setSArg(_BN[side].MiddleIntermediate));
        (_SB[0] = P.thumb, _SB[1] = 0, _SB[2] = 0, setSArg(_BN[side].ThumbProximal));
        (_SB[0] = P.thumb * 0.9, _SB[1] = 0, _SB[2] = 0, setSArg(_BN[side].ThumbIntermediate));
        (_SB[0] = P.thumb * 0.6, _SB[1] = 0, _SB[2] = 0, setSArg(_BN[side].ThumbDistal));
      }
    }
}
export function advanceQinPose(a, o, k, _t, SIDESArg, QIN_ARMArg, QIN_HANDArg, _SB, setSArg, _BN){
if (o.qin && k > 0.2){
      const tt = _t + a.phase;
      for (const side of SIDESArg){
        const P = QIN_ARMArg[side], H = QIN_HANDArg[side];
        (_SB[0] = P.sx, _SB[1] = P.sy, _SB[2] = P.sz, setSArg(_BN[side].UpperArm));
        (_SB[0] = P.ex, _SB[1] = P.ey || 0, _SB[2] = P.ez || 0, setSArg(_BN[side].LowerArm));
        (_SB[0] = H.hx, _SB[1] = H.hy, _SB[2] = H.hz, setSArg(_BN[side].Hand));
        const osc = Math.sin(tt * P.rate * 6.2832);
        (_SB[0] = H.curl + P.pluck * Math.max(0, osc), _SB[1] = 0, _SB[2] = 0, setSArg(_BN[side].IndexProximal));
        (_SB[0] = H.curl + P.pluck * Math.max(0, -osc), _SB[1] = 0, _SB[2] = 0, setSArg(_BN[side].MiddleProximal));
        (_SB[0] = H.mid, _SB[1] = 0, _SB[2] = 0, setSArg(_BN[side].IndexIntermediate));
        (_SB[0] = H.mid, _SB[1] = 0, _SB[2] = 0, setSArg(_BN[side].MiddleIntermediate));
        (_SB[0] = H.thumb, _SB[1] = 0, _SB[2] = 0, setSArg(_BN[side].ThumbProximal));
        (_SB[0] = H.thumb * 0.9, _SB[1] = 0, _SB[2] = 0, setSArg(_BN[side].ThumbIntermediate));
        (_SB[0] = H.thumb * 0.6, _SB[1] = 0, _SB[2] = 0, setSArg(_BN[side].ThumbDistal));
      }
    }
}
export function advanceBrushPose(a, dt, o, w, rein, BRUSH, _nwEvArg, brushNextWait, groomGoalsArg, routeToHorseArg, ease01Arg, _SB, setSArg, brushState){
if (o.brush){
      const ev = o.brushEvery || BRUSH.every;
      brushState.a = a; brushState.ev = ev; _nwEvArg = ev;
      const nextWait = brushNextWait;               // 原为每帧闭包
      if (a.brushT <= 0){
        a.brushWait -= dt;
        /* 被马车载着 / 在驾车 / 系马 / 拿草喂草的行程中不开新一轮刷马。
           刷马站位是**马此刻身侧**（groomGoalsArg），不再写死坐标。 */
        if (a.brushWait <= 0 && w < 0.3 && !a.ride && rein < 0.05 && a.chore === 'idle' && !a.riteBusy){
          if (a.def.chores){
            const G4 = groomGoalsArg(a.def.chores);
            if (G4){
              a.chore = 'toBrush';
              routeToHorseArg(a, G4.brush, G4.H, a.def.chores.speed);
            }
          } else a.brushT = 1e-4;
        }
      }
      let bw2 = 0;
      if (a.brushT > 0){
        a.brushT += dt;
        const u = Math.min(1, a.brushT / BRUSH.dur);
        bw2 = u < 0.10 ? ease01Arg(u / 0.10) : (u < 0.90 ? 1 : 1 - ease01Arg((u - 0.90) / 0.10));
        if (u >= 1){ a.brushT = 0; a.brushWait = nextWait(); }   // ⚠️ 收完必须重排间歇，否则会一轮接一轮
      }
      a.brushW = bw2;
      if (bw2 > 0.001){
        const st3 = Math.sin(a.brushT * 6.2832 * BRUSH.hz);
        (_SB[0] = BRUSH.elbow * bw2 - BRUSH.amp * st3 * bw2, _SB[1] = 0, _SB[2] = 0, setSArg('RightLowerArm'));
        (_SB[0] = BRUSH.wrist * bw2 + BRUSH.wAmp * st3 * bw2, _SB[1] = 0, _SB[2] = 0, setSArg('RightHand'));
        /* 握住刷柄：食指/中指弯、拇指内收（比端茶扣得更紧 —— 刷子要受力） */
        (_SB[0] = 0.95 * bw2, _SB[1] = 0, _SB[2] = 0, setSArg('RightIndexProximal'));
        (_SB[0] = 0.95 * bw2, _SB[1] = 0, _SB[2] = 0, setSArg('RightMiddleProximal'));
        (_SB[0] = 0.70 * bw2, _SB[1] = 0, _SB[2] = 0, setSArg('RightIndexIntermediate'));
        (_SB[0] = 0.70 * bw2, _SB[1] = 0, _SB[2] = 0, setSArg('RightMiddleIntermediate'));
        (_SB[0] = -0.62 * bw2, _SB[1] = 0, _SB[2] = 0, setSArg('RightThumbProximal'));
        (_SB[0] = -0.55 * bw2, _SB[1] = 0, _SB[2] = 0, setSArg('RightThumbIntermediate'));
        (_SB[0] = -0.36 * bw2, _SB[1] = 0, _SB[2] = 0, setSArg('RightThumbDistal'));
      }
    }
}
export function advanceChoresPose(a, dt, o, groomGoalsArg, approachArg, horsePoseArg, GROOM_HArg, holdHorseArg, _grDt, _grH, groomDistTo, groomFaceTo, groomGoTo, routeToHorseArg, turnTowardArg, _SB, setSArg, _t, detArg, groomState){
if (a.def.chores && !a.riteBusy){          // 礼仪·接马期间杂役暂停（由 tickRiteGroom 驱动）
      const C = a.def.chores;
      const G3 = groomGoalsArg(C);              // 实时站位（null = 马还没装好 ⇒ 原地待着）
      const H3 = G3 ? G3.H : null;
      a.choreT -= dt;
      a.grabW = approachArg(a.grabW, a.chore === 'grab' ? 1 : 0, dt / 0.45);
      /* 人在马边上（≤1.95m）且不是在跑腿 ⇒ 把马按住（刷毛/喂草时马站着不动） */
      if (H3){
        const P3 = horsePoseArg(H3);
        const near = Math.hypot(a.pos.x - P3.x, a.pos.z - P3.z) < 1.95 &&
                     a.chore !== 'toHay' && a.chore !== 'grab';
        if (near !== GROOM_HArg.held){ GROOM_HArg.held = near; holdHorseArg(H3, near); }
      }
      groomState.a = a; _grDt = dt; _grH = H3;                 // 原为三条每帧闭包（见 groomDistTo 注释）
      const distTo = groomDistTo, faceTo = groomFaceTo, goTo = groomGoTo;
      /* 走向一个"会动的目标"：目标漂开 >0.12m 才重新给一次路线（每帧重给会把路径
         反复从当前位置重建、把绕行点抖掉）。
         ⚠️ 2026-10-29 两个真 bug 都在这段：
         ① "走满 8s 就认了"是固定值 —— 从草料堆走回来 8m、0.55m/s 要 15s，
            于是走到半路就判"到了"，人一边"喂草"一边还在往前走；
         ② **只在目标点变化时才重算路线** —— 而辕马是"车开进来之后才停到院场里"的，
            算路线那一刻它们还在路上（实测 z≈10），等他走回来时马已经停在 z≈2.2，
            旧路线正好从马身中间穿过去。现在走动期间每 1.2s 按当前马位重算一次。 */
      if (a.chore === 'idle'){
        faceTo(G3 ? G3.muzzle : null);
        if (G3 && distTo(G3.idle) > 0.55 && a.brushW < 0.05 && a.moveW < 0.1) goTo(G3.idle, C.speed, 0.45);
        /* 开程要等刷马收工（brushT 归零、权重落定），否则他一边刷马一边迈步 */
        if (a.choreT <= 0 && a.brushT <= 0 && a.brushW < 0.05){
          a.chore = 'toHay';
          a.hayHeld = false;                       // 空手去拿草
          a._goalKey = null;
          /* 去草料堆也要绕开停在院里的马（原来是一条直给路线，正好从两匹辕马中间穿过去） */
          routeToHorseArg(a, C.hayPt, null, C.speed);
        }
      } else if (a.chore === 'toHay'){
        /* 车可能在半路开进来停住 ⇒ 走动期间也要按当前马位重算（同 goTo 的道理） */
        a._replanT = (a._replanT || 0) + dt;
        if (a._replanT > 1.2 && !a.arrived &&
            Math.hypot(C.hayPt[0] - a.pos.x, C.hayPt[1] - a.pos.z) > 0.6){
          a._replanT = 0;
          routeToHorseArg(a, C.hayPt, null, C.speed);
        }
        if (a.arrived){ a.chore = 'grab'; a.grabT = C.grabDur; }
      } else if (a.chore === 'grab'){
        a.grabT -= dt;                             // ⚠️ 抓草有自己的计时（choreT 是 idle/feed 的）
        turnTowardArg(a, C.hayYaw, dt);               // 面向草堆再抓
        /* 左臂往堆里够 + 小幅扒拉（同喂草的慢摆口径），前俯由 grabW 抬升 lean */
        (_SB[0] = -0.62, _SB[1] = 0, _SB[2] = 0.18, setSArg('LeftUpperArm'));
        (_SB[0] = 0.40 + 0.10 * Math.sin(_t * 2.2), _SB[1] = 0, _SB[2] = 0, setSArg('LeftLowerArm'));
        if (a.grabT <= 0){                         // 抓完：草把入手，走回马嘴边
          a.chore = 'back';
          a.hayHeld = true;
          a._goalKey = null;
          if (!G3){ a.chore = 'idle'; a.hayHeld = false; }
        }
      } else if (a.chore === 'back'){
        /* 马可能在他去拿草这段时间里走了 —— 每帧对一次新站位，别按旧点硬走 */
        if (!G3){ a.chore = 'idle'; a.hayHeld = false; a.choreT = 2; }
        else if (goTo(G3.feed, C.speed, 0.30)){
          a.chore = 'feed';
          a.choreT = C.feed[0] + (C.feed[1] - C.feed[0]) * detArg(a.placeN++ + a.phase * 3.7);
        }
      } else if (a.chore === 'feed'){
        faceTo(G3 ? G3.muzzle : null);             // 面向**此刻**的马嘴递草
        if (a.choreT <= 0){                        // 喂完：收工回去站着等下一轮
          a.chore = 'idle';
          a.hayHeld = false;
          a._goalKey = null;
          a.choreT = C.wait[0] + (C.wait[1] - C.wait[0]) * detArg(a.stopN++ + a.phase * 5.9);
        }
      } else if (a.chore === 'toBrush'){
        if (!G3){ a.chore = 'idle'; }
        else if (goTo(G3.brush, C.speed, 0.26)){ a.chore = 'brush'; a.brushT = 1e-4; }
      } else if (a.chore === 'brush'){
        if (G3) turnTowardArg(a, Math.atan2(horsePoseArg(H3).x - a.pos.x, horsePoseArg(H3).z - a.pos.z), dt);
        if (a.brushT <= 0){                        // 一轮刷完，退回看马的站位，不在马身边干站着
          a.chore = 'brushBack';
          a._goalKey = null;
        }
      } else if (a.chore === 'brushBack'){
        if (!G3 || goTo(G3.idle, C.speed, 0.30)){
          a.chore = 'idle';
          /* 刷完立刻轮到喂草。两侧各自计时会让"间歇较短的那一项"反复抢先
             （实测喂草整整 200 秒轮不到）⇒ 这里显式把下一个杂役让给喂草；
             喂完时 brushWait 早已减到负值，下一轮自然接刷马，形成交替。 */
          a.choreT = 0;
        }
      }
    }
}
export function advanceTeaHands(a, dt, o, visiting, w, st2, relaxed, armBaseX, armBaseZ, handBase, detArg, ease01Arg, TEA_ARMArg, SIT_ARMArg, TEA_SIT_ARMArg, _SB, setSArg){
if (o.tea && (!visiting || (a.offerW || 0) > 0.001) && w < 0.05){
      let sip = 0;
      if (visiting){
        /* 迎客到访（S4）：举盏的权重由导演层给（1.2s 举到位、停 4.5s、1s 放下），
           不走"自己口渴喝一口"那套循环 —— 客人还坐着，主人不该自己灌茶。 */
        sip = a.offerW || 0;
        a.sipW = sip;
        a.teaT = 0;
      } else {
      a.teaWait -= dt;
      if (a.teaWait <= 0 && a.teaT <= 0){
        a.teaT = 1e-4;
        a.teaWait = o.teaEvery[0] + (o.teaEvery[1] - o.teaEvery[0]) * detArg(a.teaN++ + a.phase * 5.1);
      }
      if (a.teaT > 0){
        a.teaT += dt;
        const u = Math.min(1, a.teaT / 4.2);
        sip = u < 0.31 ? ease01Arg(u / 0.31) : (u < 0.69 ? 1 : 1 - ease01Arg((u - 0.69) / 0.31));
        if (u >= 1) a.teaT = 0;
      }
      a.sipW = sip;
      }
      const A = TEA_ARMArg.hold, B = TEA_ARMArg.lift;
      /* 抬手权重：sip 0→0.35 是从"垂手"抬到胸前（hold），0.35→1 才是举到颌下（lift）。
         ⚠️ 2026-10-25：原来 sip=0 就直接写 hold ⇒ 他**一整天端着一只看不见的盏**，
         出图里读成"伸手/让路"（杯子 3.9cm，被袖口挡住）。现在手垂着，喝茶才抬。 */
      const r1 = Math.min(1, sip / 0.35);
      const r2 = Math.max(0, Math.min(1, (sip - 0.35) / 0.65));
      /* ⚠️⚠️ 2026-11-12 老黄真机截图："喝茶时坐姿穿模"（手臂插进身体/椅子）。
         根因：TEA_ARMArg 的 hold/lift 两组角是**站姿**解出来的（见 16a-actor-props 里
         那段求解注释），而 sf 是"坐着喝茶"——人已经坐下（髋降 0.36m），这两组绝对角
         把手臂抬到**站立时**的胸前高度，等于相对坐姿多抬了 0.36m ⇒ 插进身体。
         通用坐姿补偿 SIT_ARMArg（见上方注释）只叠在 relaxed 分支上，而本段在其后
         **绝对覆盖**右臂 ⇒ 补偿被整个冲掉。所以这里必须自己把 sl 带上。
         做法：与 SIT_ARMArg 同一套加权口径（x 前摆 / z 外展 / ex 屈肘），按 sl 乘进去。
         ⚠️ 只在"正在喝茶（r1>0）"时叠 —— r1=0 时 keep 的就是 relaxed 分支已经算好的
            坐姿手位，不能再加一遍（会叠加成两倍）。 */
      const bl = armBaseX() + SIT_ARMArg.x * st2;
      const bz = armBaseZ('Right') - SIT_ARMArg.z * st2;
      const hbR = handBase('Right');
      const exB = (relaxed ? relaxed.ex : 0) + SIT_ARMArg.ex * st2;
      /* 2026-12-02：坐姿休息起手从 SIT_ARMArg 出发（r1=0 时对齐双膝手位），避免 r1∈(0,1) 先回落穿座板；
         端起到位后（r1=1）走 TEA_SIT_ARMArg，站姿（st2=0）逐位等价。 */
      (_SB[0] = bl * (1 - r1) + (A.sx + (B.sx - A.sx) * r2 + TEA_SIT_ARMArg.x * st2) * r1, _SB[1] = 0, _SB[2] = bz * (1 - r1) + (A.sz + (B.sz - A.sz) * r2 - TEA_SIT_ARMArg.z * st2) * r1, setSArg('RightUpperArm'));
      (_SB[0] = exB * (1 - r1) + (A.ex + (B.ex - A.ex) * r2 + TEA_SIT_ARMArg.ex * st2) * r1, _SB[1] = 0, _SB[2] = 0, setSArg('RightLowerArm'));
      (_SB[0] = (hbR[0] + SIT_ARMArg.hx * st2) * (1 - r1) + (A.hx + (B.hx - A.hx) * r2 + TEA_SIT_ARMArg.hx * st2) * r1, _SB[1] = hbR[1] * (1 - r1), _SB[2] = hbR[2] * (1 - r1), setSArg('RightHand'));
      /* 指节：虚握盏身（食指/中指弯、拇指内收扣住盏沿） */
      const cu = 0.80 + 0.10 * sip;
      (_SB[0] = cu, _SB[1] = 0, _SB[2] = 0, setSArg('RightIndexProximal'));
      (_SB[0] = cu, _SB[1] = 0, _SB[2] = 0, setSArg('RightMiddleProximal'));
      (_SB[0] = 0.55, _SB[1] = 0, _SB[2] = 0, setSArg('RightIndexIntermediate'));
      (_SB[0] = 0.55, _SB[1] = 0, _SB[2] = 0, setSArg('RightMiddleIntermediate'));
      (_SB[0] = -0.55, _SB[1] = 0, _SB[2] = 0, setSArg('RightThumbProximal'));
      (_SB[0] = -0.50, _SB[1] = 0, _SB[2] = 0, setSArg('RightThumbIntermediate'));
      (_SB[0] = -0.33, _SB[1] = 0, _SB[2] = 0, setSArg('RightThumbDistal'));
    } else if (o.tea){
      a.sipW = 0; a.teaT = 0;      // 双手占着卷轴：不端盏、也不留上一杯的低头角
    }
}
export function advanceReinHands(a, rein, _SB, setSArg, SIDESArg, _BN){
if (rein > 0.001){
      const cw = rein;
      /* ⚠️ 2026-11-02 老黄："马夫上车后怎么又变成蓝色恶魔了"。
         实测（outputs/_diag/coach-ab-20261102：把骨逐个归位做 A/B）：
         抬前臂到 −1.10/−1.22 rad 时，**整片袖口（贴图是米白内衬）被前臂骨带到
         腿上摊成一团**，深蓝上身 + 米白一大团 ⇒ 远看就是"蓝色怪物"。
         手臂归位到垂下后完全消失 ⇒ 真因是"抬得太高 + 这个模型的袖子绑得很低"。
         这段只有 15~25m 的观看距离，"两条胳膊往前伸、抓着东西"就够了，
         不需要把前臂抬到胸前 —— 收小 0.35~0.4 rad，手落在膝前。 */
      if (!a.riteBucket) (_SB[0] = -0.85 * cw, _SB[1] = 0, _SB[2] = 0, setSArg('LeftLowerArm'));   // 礼仪·接马：左手拎着水桶，只用右手牵缰
      (_SB[0] = -0.72 * cw, _SB[1] = 0, _SB[2] = 0, setSArg('RightLowerArm'));
      (_SB[0] = 0.34 * cw, _SB[1] = 0, _SB[2] = 0, setSArg('LeftHand'));
      (_SB[0] = 0.34 * cw, _SB[1] = 0, _SB[2] = 0, setSArg('RightHand'));
      for (const sd of SIDESArg){
        (_SB[0] = 0.95 * cw, _SB[1] = 0, _SB[2] = 0, setSArg(_BN[sd].IndexProximal));
        (_SB[0] = 0.95 * cw, _SB[1] = 0, _SB[2] = 0, setSArg(_BN[sd].MiddleProximal));
        (_SB[0] = 0.70 * cw, _SB[1] = 0, _SB[2] = 0, setSArg(_BN[sd].IndexIntermediate));
        (_SB[0] = 0.70 * cw, _SB[1] = 0, _SB[2] = 0, setSArg(_BN[sd].MiddleIntermediate));
        (_SB[0] = -0.60 * cw, _SB[1] = 0, _SB[2] = 0, setSArg(_BN[sd].ThumbProximal));
        (_SB[0] = -0.52 * cw, _SB[1] = 0, _SB[2] = 0, setSArg(_BN[sd].ThumbIntermediate));
        (_SB[0] = -0.34 * cw, _SB[1] = 0, _SB[2] = 0, setSArg(_BN[sd].ThumbDistal));
      }
    }
}
export function advanceHayHands(a, o, _SB, HAY_ARM, _t, setSArg){
if (o.hay && a.hayHeld && a.coachW < 0.05 && a.tieW < 0.05){
      /* 递草的慢摆（2026-10-27 老黄："没有任何动作"）：前臂 ±0.10rad、约 5.7s 一个来回，
         草把跟着手腕上下 ~7cm —— 远看是"把草往马嘴前送一送"，不是端着一动不动。 */
      (_SB[0] = HAY_ARM.ex + 0.10 * Math.sin(_t * 1.1 + a.phase), _SB[1] = 0, _SB[2] = 0, setSArg('LeftLowerArm'));
      (_SB[0] = 0.70, _SB[1] = 0, _SB[2] = 0, setSArg('LeftIndexProximal'));
      (_SB[0] = 0.70, _SB[1] = 0, _SB[2] = 0, setSArg('LeftMiddleProximal'));
      (_SB[0] = 0.50, _SB[1] = 0, _SB[2] = 0, setSArg('LeftIndexIntermediate'));
      (_SB[0] = 0.50, _SB[1] = 0, _SB[2] = 0, setSArg('LeftMiddleIntermediate'));
      (_SB[0] = -0.45, _SB[1] = 0, _SB[2] = 0, setSArg('LeftThumbProximal'));
      (_SB[0] = -0.38, _SB[1] = 0, _SB[2] = 0, setSArg('LeftThumbIntermediate'));
      (_SB[0] = -0.24, _SB[1] = 0, _SB[2] = 0, setSArg('LeftThumbDistal'));
    }
}
export function advanceScrollHands(a, dt, o, visiting, w, relaxed, armBaseX, armBaseZ, handBase, SCROLL, detArg, ease01Arg, _SB, setSArg, SIDESArg, _BN){
if (o.scroll && !visiting && w < 0.05){
      a.scrollT += dt;
      if (a.scrollPhase === 0 && a.scrollT >= a.scrollHold){
        a.scrollPhase = 1; a.scrollT = 0;
      } else if (a.scrollPhase === 1 && a.scrollT >= SCROLL.trans){
        a.scrollPhase = 2; a.scrollT = 0;
        a.teaT = 1e-4;                                   // 卷轴放下了，端盏
        a.teaWait = o.teaEvery[0] + (o.teaEvery[1] - o.teaEvery[0]) * detArg(a.teaN++ + a.phase * 5.1);
      } else if (a.scrollPhase === 2 && a.teaT <= 0 && a.scrollT > 0.1){
        a.scrollPhase = 3; a.scrollT = 0;                // 喝完，把卷轴捧回去
      } else if (a.scrollPhase === 3 && a.scrollT >= SCROLL.trans){
        a.scrollPhase = 0; a.scrollT = 0;
        a.scrollHold = SCROLL.hold[0] + (SCROLL.hold[1] - SCROLL.hold[0]) * detArg(a.scrollN++ + a.phase * 7.7);
      }
      const u2 = a.scrollT / SCROLL.trans;
      a.scrollW = a.scrollPhase === 0 ? 1
                : a.scrollPhase === 1 ? 1 - ease01Arg(u2)
                : a.scrollPhase === 2 ? 0 : ease01Arg(u2);
      if (a.scrollW > 0.001){
        const w2 = a.scrollW, L = SCROLL.L, Rr = SCROLL.R;
        /* 从"自然垂手"的基准过渡（含手腕角）—— 只过渡上臂会让手在收起/捧起时闪一下。 */
        const hbL = handBase('Left'), hbR = handBase('Right');
        const exB = relaxed ? relaxed.ex : 0;
        (_SB[0] = armBaseX() * (1 - w2) + L.sx * w2, _SB[1] = L.sy * w2, _SB[2] = armBaseZ('Left') * (1 - w2) + L.sz * w2, setSArg('LeftUpperArm'));
        (_SB[0] = armBaseX() * (1 - w2) + Rr.sx * w2, _SB[1] = Rr.sy * w2, _SB[2] = armBaseZ('Right') * (1 - w2) + Rr.sz * w2, setSArg('RightUpperArm'));
        (_SB[0] = L.ex * w2 + exB * (1 - w2), _SB[1] = 0, _SB[2] = 0, setSArg('LeftLowerArm'));
        (_SB[0] = Rr.ex * w2 + exB * (1 - w2), _SB[1] = 0, _SB[2] = 0, setSArg('RightLowerArm'));
        (_SB[0] = SCROLL.hx * w2 + hbL[0] * (1 - w2), _SB[1] = hbL[1] * (1 - w2), _SB[2] = hbL[2] * (1 - w2), setSArg('LeftHand'));
        (_SB[0] = SCROLL.hx * w2 + hbR[0] * (1 - w2), _SB[1] = hbR[1] * (1 - w2), _SB[2] = hbR[2] * (1 - w2), setSArg('RightHand'));
        /* 握木轴：食指/中指扣住、拇指内收（比端盏更实 —— 卷轴是有重量的） */
        for (const sd of SIDESArg){
          (_SB[0] = 0.85 * w2, _SB[1] = 0, _SB[2] = 0, setSArg(_BN[sd].IndexProximal));
          (_SB[0] = 0.85 * w2, _SB[1] = 0, _SB[2] = 0, setSArg(_BN[sd].MiddleProximal));
          (_SB[0] = 0.62 * w2, _SB[1] = 0, _SB[2] = 0, setSArg(_BN[sd].IndexIntermediate));
          (_SB[0] = 0.62 * w2, _SB[1] = 0, _SB[2] = 0, setSArg(_BN[sd].MiddleIntermediate));
          (_SB[0] = -0.55 * w2, _SB[1] = 0, _SB[2] = 0, setSArg(_BN[sd].ThumbProximal));
          (_SB[0] = -0.48 * w2, _SB[1] = 0, _SB[2] = 0, setSArg(_BN[sd].ThumbIntermediate));
          (_SB[0] = -0.30 * w2, _SB[1] = 0, _SB[2] = 0, setSArg(_BN[sd].ThumbDistal));
        }
      }
    } else if (o.scroll){
      /* 迎客期间：卷轴**在 0.55s 内收掉**，不是"啪"一下消失 —— 这一步就发生在客人面前，
         直接归零会让手里的卷轴凭空不见。收完再回到"垂手"基线。 */
      a.scrollW = Math.max(0, a.scrollW - dt / 0.55);
      if (a.scrollW <= 1e-3){ a.scrollPhase = 0; a.scrollT = 0; }
    }
}
