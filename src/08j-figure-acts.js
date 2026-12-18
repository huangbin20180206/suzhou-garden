// 08j-figure-acts.js — 2026-12-18 硬化批二十三：自 08b-figures.js 原 L15 与 L1788–2005 整块搬出（共 219 行，逐字节未改）。
// 人物动作状态机：figSmooth / figHash / figWin / figActInit / tickFigureAction(f, dt)（119 行：先生作揖 salute / 品茗举盏 sip / 对弈思考 board / 抚琴 qin / 书童小跳 hop / 仕女汲水 draw 六种动作；只写 pivot 层，相位由站位散列派生、不吃 jr/WR；对弈支原样抽成同文件私有 figActBoard）。
// 只依赖 00-config 的 TAU（_SIDES 只被本模块用，随行搬家）；不 import 08b；08b 先 import 再 export 列表转出 tickFigureAction（同一绑定），11-loop / 探针零改动。
import { TAU } from './00-config.js';

const _SIDES = [-1, 1];   // 左右两侧；模块常量，免得每帧新建数组

/* ═══════════════════════════════════════════════════════════════════════════════
   人物动作状态机（2026-10-21 · 人物 P0「不换模型加动作」）
   ─────────────────────────────────────────────────────────────────────────────
   每个角色一个 `userData.act = { kind, c, w, ph, period, spine, head, arms, hop }`：
     · kind  按**身份/姿势**在第一次驱动时定死（poseName），运行期不再改 ——
       不会出现"这一帧作揖、下一帧抬头"；
     · c     动作时钟，只吃 dt（帧率无关，与风/水/散步同一口径），且**只在 visible 时累加**：
       时段/天气把人藏起来再放出来是"接着做"，不会因为积了十分钟而瞬跳；
     · w     当前动作权重（0 = 完全回到默认姿势）；
     · ph    每个角色自己的相位偏移。
   三条纪律（都是这个项目栽过的地方）：
     ① **只写新加的 pivot**（figSpine / figArmR/L / figHop）。root 的 position.y、
        rotation.x、rotation.z、visible 仍归 11-loop 的人物循环，两处不重叠；
     ② 相位/周期用**站位散列**派生（figHash），不吃 jr/WR：那两条流是建场顺序的一部分
        （08 的补石、延迟批还要接着抽），在求值期多抽一次会让后面所有落点整体前移一格，
        而且不报错。与 11-loop 路灯"布点序号派生"是同一手法；
     ③ 起落一律用 figSmooth（两端导数为 0）的包络，ramp 0.6~1.2s；不用高频 sin
        （每帧相位 >0.8rad 会被读成抽搐 —— 2026-10-21 马"抖颈"那次的教训）。 */

/* 平滑窗：0→1→0，两端导数为 0 */
function figSmooth(a, b, x){
  if (b === a) return x >= b ? 1 : 0;
  let u = (x - a) / (b - a);
  u = u < 0 ? 0 : u > 1 ? 1 : u;
  return u * u * (3 - 2 * u);
}
/* 0..1 的确定性散列（整数输入 → 相位） */
function figHash(n){
  let h = (n | 0) ^ 0x9E3779B9;
  h = Math.imul(h ^ (h >>> 15), 0x85EBCA6B);
  h = Math.imul(h ^ (h >>> 13), 0xC2B2AE35);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
/* 窗口：u 落在 [a,b] 内为 1，两端各 ramp 过渡 */
function figWin(u, a, b, ramp){
  return figSmooth(a, a + ramp, u) * (1 - figSmooth(b - ramp, b, u));
}

function figActInit(f){
  const pn = f.userData.poseName || '';
  const h = figHash(Math.round(f.position.x * 71) * 131 + Math.round(f.position.z * 89) * 17);
  const a = {
    kind: null, c: 0, w: 0, ph: h * TAU, period: 0,
    spine: f.userData.spine || null,
    head: f.userData.head || null,
    headBase: f.userData.headBase || 0,
    arms: f.userData.arms || null,
    hop: f.userData.hop || null,
    cup: f.userData.cup || null,
  };
  /* 周期带上散列 ⇒ 同场景多个同类角色不会整齐划一地一起动（"广场舞"感） */
  if (pn === 'read')       { a.kind = 'salute'; a.period = 12.5 + h * 5.0; }  // 先生作揖
  else if (pn === 'tea')   { a.kind = 'sip';    a.period = 8.0 + h * 1.8; }   // 品茗举盏
  else if (pn === 'go')    { a.kind = 'board';  a.period = 5.4 + h * 2.4; }   // 对弈思考
  else if (pn === 'qin')   { a.kind = 'qin';    a.period = 3.2 + h * 0.6; }   // 抚琴
  else if (pn === 'child') { a.kind = 'hop';    a.period = 1.55 + h * 0.45; } // 书童小跳
  else if (pn === 'draw')  { a.kind = 'draw';   a.period = 8.5 + h * 3.0; }   // 仕女汲水
  /* 'observe'（散步中）/ 'pointDown'（马夫，已有 makeGroomArm 的摆臂）/
     'watchAdult' / 'watchChild'（看烟花一家已有 updateWatchers）→ 不接第二套动作：
     他们的动作已经在别处驱动，再接一套就是两处抢同一根 pivot。 */
  f.userData.act = a;
  return a;
}

/* 由 11-loop 的人物循环逐帧调用（每帧每角色一次）。 */
export function tickFigureAction(f, dt){
  const a = f.userData.act || figActInit(f);
  if (!a.kind || !f.visible) return;        // 藏起来时不推进：放出来是接着做
  a.c += dt;
  a.t = a.c;                                // 别名：状态里同时留 t（探针/门禁读 act.t 更顺）
  const sp = a.spine, hd = a.head, arms = a.arms, hop = a.hop;
  /* 相位偏移按角色散列摊开：同一类角色的动作互相错开，不同步 */
  const phOff = a.ph / TAU;

  if (a.kind === 'salute'){
    /* ── 先生作揖 ───────────────────────────────────────────────────────────
       周期后 55% 处起，2.6s 一个来回：起 0.9s / 停 0.8s / 落 0.9s。
       躯干 0.30rad（≈17°，再大就读成鞠躬）、双臂内合 0.38rad + 前抬 0.20rad
       —— 捧卷的双手向胸前收拢，"拱手"才成立（幅度都压在 0.5rad 以内）。 */
    const P = a.period, dur = 2.6;
    const u = ((a.c / P) + phOff) % 1;
    const x = u * P - P * 0.55;
    const w = (x <= 0 || x >= dur) ? 0
            : (x < dur * 0.5 ? figSmooth(0, 0.9, x) : figSmooth(0, 0.9, dur - x));
    a.w = w;
    if (sp) sp.rotation.x = 0.30 * w;
    if (hd) hd.rotation.x = a.headBase + 0.12 * w;      // 头再低一点，不与躯干同角（同角=僵）
    if (arms){
      for (const s of _SIDES){
        const pv = s > 0 ? arms.R : arms.L;
        if (!pv) continue;
        pv.rotation.z = -s * 0.38 * w;                  // 两侧向中线合
        pv.rotation.x = -0.20 * w;                      // 略前抬
      }
    }
    return;
  }

  if (a.kind === 'sip'){
    /* ── 品茗举盏 ───────────────────────────────────────────────────────────
       周期 8~9.8s：闲 30% → 举（1.5s ramp）→ 停 → 落（1.5s ramp）。
       臂 0.50rad、腕（杯）再倾 0.34rad、头低 0.34rad、躯干 0.08rad —— 四个量一起凑。
       ⚠️ 物理上限如实记在这里：'take' 袖型的肩→手只有 0.216m，单靠转肩最多抬起 ~0.10m，
         杯口到不了嘴唇（脸心 1.445 / 杯口 0.98）。要"真喝到"必须重排 take 的点列或把杯子
         挂到会动的手骨上 —— 那是改默认姿势，本次不动。现在的读法是"举盏近颌 + 低头就盏"。 */
    const P = a.period;
    const u = ((a.c / P) + phOff) % 1;
    let w = 0;
    if (u > 0.30 && u < 0.82){
      const x = (u - 0.30) / 0.52;
      w = Math.min(figSmooth(0, 0.36, x), figSmooth(0, 0.36, 1 - x));
    }
    a.w = w;
    if (sp) sp.rotation.x = 0.08 * w;
    if (hd) hd.rotation.x = a.headBase + 0.34 * w;
    if (arms && arms.R){
      arms.R.rotation.x = -0.50 * w;
      arms.R.rotation.y = -0.10 * w;                    // 略向身体中线收，杯对准脸
    }
    /* 杯/碟跟着手腕倾（它们与手同在一个肩枢轴里 ⇒ "跟手"这条已满足，倾角只是让"喝"读得出来） */
    if (a.cup){
      for (const o of a.cup) o.rotation.x = -0.34 * w;
    }
    return;
  }

  if (a.kind === 'board'){ figActBoard(a, sp, hd, arms, phOff); return; }   // 批五十七：对弈四段（看盘/抬头/伸手/点头）原样抽去同文件私有 figActBoard

  if (a.kind === 'qin'){
    /* ── 抚琴：身体轻摆 + 双手交替拨弦 ──────────────────────────────────────
       摆身 3.2~3.8s（要求 2~4s）、拨弦 2.4s；两只手相位差 π ⇒ 一上一下交替。
       拨弦幅度 0.13rad（手抬落 ~6cm，正好在弦上方那一小段），不是"挥胳膊"。
       头几乎不动（0.035rad）—— 抚琴的人是静的，动的是手。 */
    const env = Math.min(1, a.c * 0.6);                 // 2s 淡入：首次出现不"猛地开始摆"
    const w1 = a.c * TAU / a.period;
    const w2 = a.c * TAU / (a.period * 1.7);
    const pl = a.c * TAU / 2.4;
    a.w = env;
    if (sp){
      sp.rotation.z = 0.05 * env * Math.sin(w1 + a.ph);          // 左右
      sp.rotation.x = 0.03 * env * Math.sin(w2 + a.ph * 1.7);    // 前后（更慢，不同频才对）
    }
    if (hd) hd.rotation.x = a.headBase + 0.035 * env * Math.sin(pl + a.ph);
    if (arms){
      const R = 0.5 - 0.5 * Math.cos(pl + a.ph);
      const L = 0.5 - 0.5 * Math.cos(pl + a.ph + Math.PI);
      if (arms.R) arms.R.rotation.x = -0.13 * env * R;
      if (arms.L) arms.L.rotation.x = -0.13 * env * L;
    }
    return;
  }

  if (a.kind === 'hop'){
    /* ── 书童小跳（"原地小跳 + 落地缓冲"）──────────────────────────────────
       一跳 1.55~2.0s；跳高 0.10m（≤0.12 的红线）。
       ⚠️ 落地缓冲用**压扁**（枢轴原点在脚底）而不是整体下移 —— 下移会让裙摆穿地；
         压扁时脚底不动，视觉上仍是"蹲一下再起"。 */
    const P = a.period;
    const u = ((a.c / P) + phOff) % 1;
    const air = Math.sin(Math.PI * u);
    const sq = 1 - 0.07 * Math.max(0, Math.cos(TAU * u));
    a.w = air;
    if (hop){
      hop.position.y = 0.10 * air;
      hop.scale.set(1 + (1 - sq) * 0.6, sq, 1 + (1 - sq) * 0.4);
      hop.rotation.z = 0.06 * Math.sin(TAU * u + a.ph);   // 左右一点，别像弹簧
    }
    if (hd) hd.rotation.x = a.headBase + 0.06 * air;
    return;
  }

  if (a.kind === 'draw'){
    /* ── 仕女汲水（井边）────────────────────────────────────────────────────
       周期 8.5~11.5s 的正弦：脊柱再前屈 0.12rad（叠加静态 leanX 0.17 ⇒ 0.29 的"俯身"），
       头略回收一点（看井绳）。⚠️ 手臂**不转**：她的木桶挂在 root 上（attachWoodBucket
       用世界坐标反算的局部位置），一转臂手就离开提梁 —— 手在 y≈0.975、枢轴在 0.86，
       光靠脊柱前屈手只动 1.4cm，桶不用跟也看不出来。 */
    const w = 0.5 - 0.5 * Math.cos(a.c * TAU / a.period);
    a.w = w;
    if (sp) sp.rotation.x = 0.12 * w;
    if (hd) hd.rotation.x = a.headBase - 0.05 * w;
    return;
  }
}

/* 批五十七：tickFigureAction 的对弈支（看盘 → 抬头思考 → 伸手落子 → 收回点头）原样抽成同文件私有 helper。
   吃形参 a（该角色 act 状态）、sp/hd/arms（三 pivot 引用，可为 null）与 phOff（相位偏移）；只写 pivot 与 a.w，不碰别的分支。 */
function figActBoard(a, sp, hd, arms, phOff){
    /* ── 对弈：看盘 → 抬头思考 → 伸手落子 → 收回点头 ────────────────────────
       ⚠️ 2026-10-25 老黄："下棋的两个人像僵尸，一动不动，固定的动作和位置异常怪异"。
       根因两条：① 基础姿势把**头压到 0.40rad（23°）**、躯干不动 ⇒ 远看就是两个驼背人；
       ② 动作幅度只有 0.10~0.22rad，18~25m 外折算不到 2 个像素，等于没有。
       改法：基础低头收到 0.24；四段幅度全部放大（思考抬头 −0.34、伸手 −0.35），
       再加一条很慢的躯干左右微摆（0.02rad）——静止的"呼吸感"比大动作更管用。
       伸手仍只到盘沿：盘心离凳心 1.10m、人前伸只有 ~0.70（见 SLEEVE.go 的注释），
       硬做"落子"会把手拉长成橡皮。 */
    const P = a.period;
    const u = ((a.c / P) + phOff) % 1;
    const lean = figWin(u, 0.02, 0.46, 0.10);
    const up   = figWin(u, 0.50, 0.72, 0.08);
    const nod  = figWin(u, 0.74, 0.90, 0.08);
    const reach= figWin(u, 0.64, 0.96, 0.10);
    a.w = Math.max(lean, up, reach);
    if (sp){
      /* −0.05 是**坐直**的基线：光把头抬高不够，躯干还略微前倾时整个人仍读作"趴在桌上"。 */
      sp.rotation.x = -0.02 + 0.03 * lean - 0.02 * up + 0.02 * nod; // 2026-10-26改直：原来趴桌（0.10/-0.06）
      sp.rotation.z = 0.020 * Math.sin(a.c * 1.05 + a.ph);       // 慢摆：静物感的分界线
    }
    if (hd){
      hd.rotation.x = a.headBase + 0.03 * lean - 0.12 * up + 0.05 * nod;
      hd.rotation.y = 0.20 * up + 0.05 * Math.sin(a.c * 0.7 + a.ph * 1.3);   // 抬头时转头"看"
    }
    if (arms && arms.R){
      arms.R.rotation.x = -0.35 * reach;
      arms.R.rotation.y = -0.30 * reach;      // 向身体中线收 = 手移向棋盘
    }
    if (arms && arms.L){
      /* 左手偶尔换个搭腿的位置（0.9rad 的慢周期）：不加这条，两只手都是"焊住的" */
      arms.L.rotation.x = -0.06 * Math.max(0, Math.sin(a.c * 0.55 + a.ph * 2.1));
    }
    return;
}
