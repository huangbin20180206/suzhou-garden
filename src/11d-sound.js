// 11d-sound: 音景（程序化合成）—— 2026-11-28 从 11-loop.js 原样移出（polish3 拆大循环第 1 步）。
/* 搬家纪律：
   · 闭包正文逐字未改，唯一改写是 viewYaw（11-loop 的可变 let）→ 注入的 getViewYaw()，读到的是同一帧的值。
   · 有状态 / 有副作用的依赖（ENV、WIND、surfaceState、bindRippleSound、资产 URL 三件套）一律由
     11-loop 以参数注入，本模块只静态 import 两个纯叶子（00c-spatial、12a-presets），二者在 11-loop
     的 import 表里早已求值 ⇒ 新增本模块不改变 ESM 求值顺序。
   · createSoundscape() 仍在 11-loop 原位置（音景段）调用；工厂体内只建闭包变量 + 调一次
     bindRippleSound，没有 Math.random 消耗（随机只发生在 ensure()/调度器里，与搬家前一致）⇒ 随机流顺序不变。 */
import { pondEar, spatialPan, nearestSpot } from './00c-spatial.js';
import { soundPlan, footstepVoice } from './12a-presets.js';

/* ══ 音景（程序化合成，零音频资产）══
   六层，全部 Web Audio 原语：
   · 风 wind    ：低通白噪声（0.5× 回放压低频），音量跟风场（天气底值风 + 阵风包络）
   · 雨 rain    ：带通白噪声（1.5kHz 中心），音量跟 rainAmount
   · 虫 cricket ：4.3kHz 三角波 × 11Hz 幅度调制 —— 经典的"蛐蛐"合成，夜 + 安静 + 非冬
   · 蝉 cicada  ：带通白噪（4.2kHz）× 55Hz 深幅度调制 —— 那种"知——"的一片蝉噪，夏 + 白天 + 安静
   · 蛙 frog    ：230~320Hz 方波短脉冲串（3~5 声一组），夏 + 夜/暮 + 安静
   · 鸟 bird    ：晨间短促滑音，三种鸟随机（门控值，不是持续电平）
   AudioContext 在第一次点"音景"时才创建（自动播放策略要求用户手势）。
   各层音量都压得很低 —— 环境音要的是"听得见才对"，不是"听得清"。

   ⚠️ plan(p) 是**纯函数**：给定环境参数直接算出各层目标音量，不含任何音频节点操作。
   这不是洁癖 —— 音景是典型的"全静默失效"区：接线断了不报错、不崩、页面照常跑，
   而在无音频设备的 CI 里根本听不见"该响的时候没响"。把它做成纯函数，门禁才能
   直接断言"夏天白天该有蝉、夏夜该有蛙、冬天没有虫鸣"，不必依赖真的出声。 */
export const BIRD_SPECIES = [
  /* 山雀：细碎高挑，全年可见；画眉：婉转下行，春夏为主；白头鹎：急促三连，南方常见 */
  { name:'山雀',   f0:[2600, 3300], n:[2, 3], slope:1.25, dur:0.13, gap:0.16, vol:0.050, w:{ spring:1, summer:1, autumn:1.4, winter:2.0 } },
  { name:'画眉',   f0:[1750, 2100], n:[3, 4], slope:0.82, dur:0.20, gap:0.22, vol:0.055, w:{ spring:1.8, summer:1.4, autumn:0.6, winter:0 } },
  { name:'白头鹎', f0:[2000, 2450], n:[2, 4], slope:1.10, dur:0.11, gap:0.13, vol:0.045, w:{ spring:1.5, summer:1.2, autumn:1.0, winter:0.3 } },
];
/** 建音景。deps：{ ENV, WIND, surfaceState, bindRippleSound, assetUrl, withCdnFallback, ASSET_CDN, getViewYaw, leafDrumSpots }
    getViewYaw 必须是取值函数（11-loop 每帧 refreshViewYaw 改写那个 let）。
    leafDrumSpots：叶鼓声源表 [{ x, z, name }]（11-loop 由 08c TERRACE_BANANAS + 15f GARDEN_BANANA 拼成），缺省空表 = 不定位。 */
export function createSoundscape({ ENV, WIND, surfaceState, bindRippleSound, assetUrl, withCdnFallback, ASSET_CDN, getViewYaw, leafDrumSpots = [] }){
  let ctx = null, master = null, rainG = null, windG = null, lapG = null, lapPan = null;
  let _stepNoiseBuf = null;          // 脚步声专用噪声（批次 #17，ensure() 里建）
  let footstepCount = 0;             // 门禁可读：实际触发过多少次
  let cricketCarrier = null, cricketMod = null, cricketG = null;
  let cicadaG = null, frogG = null, frogPan = null, _frogPan = 0;
  let on = false, birdNext = 0, frogNext = 0, drumNext = 0, chimeNext = 0, vol = 1;
  function ensure(){
    if (ctx) return true;
    try { ctx = new (window.AudioContext || window.webkitAudioContext)(); }
    catch { return false; }
    master = ctx.createGain(); master.gain.value = 0;
    master.connect(ctx.destination);
    const buf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    /* 脚步专用噪声（批次 #17）：120ms 短噪 + 尾部指数衰减 —— 单次脚步是一记
       "爆"，不是循环噪声。用独立 buffer，免去每步对 2s 长 buffer 的切片。 */
    {
      const n = Math.round(ctx.sampleRate * 0.12);
      _stepNoiseBuf = ctx.createBuffer(1, n, ctx.sampleRate);
      const sd = _stepNoiseBuf.getChannelData(0);
      for (let i = 0; i < n; i++){
        const t = i / n;
        sd[i] = (Math.random() * 2 - 1) * Math.pow(1 - t, 3.2);   // 指数包络：起音即峰值
      }
    }
    const mkNoise = (rate, type, freq, q)=>{
      const src = ctx.createBufferSource();
      src.buffer = buf; src.loop = true; src.playbackRate.value = rate;
      const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
      const g = ctx.createGain(); g.gain.value = 0;
      src.connect(f); f.connect(g); g.connect(master); src.start();
      return g;
    };
    windG = mkNoise(0.5, 'lowpass',  380, 0.50);
    rainG = mkNoise(1.0, 'bandpass', 1500, 0.55);
    /* ── 水声（2026-11-22 · 美术批次 #12）────────────────────────────────
       园子的灵魂是水，音景却一直缺"池畔拍岸"这一层。雨是 1.5kHz 带通的"沙沙"，
       水是低频的"呼噜"：低通 220Hz 白噪 + 0.11Hz 慢 LFO 幅度调制 ⇒
       波纹一阵一阵推上岸，不是恒定电平（恒定就听出是合成器了——蝉鸣层同款教训，
       LFO 走独立 amGain 闸门不进负增益）。风推水才拍岸：目标电平由 plan()
       按 windMul 联动，无风的平静池面只剩 0.004 的底噪。 */
    {
      const src = ctx.createBufferSource();
      src.buffer = buf; src.loop = true; src.playbackRate.value = 0.8;
      const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 220; lp.Q.value = 0.4;
      const am = ctx.createGain(); am.gain.value = 0.5;
      const lfo = ctx.createOscillator(); lfo.type = 'sine'; lfo.frequency.value = 0.11;
      const depth = ctx.createGain(); depth.gain.value = 0.42;
      lfo.connect(depth); depth.connect(am.gain);
      lapG = ctx.createGain(); lapG.gain.value = 0;
      /* 水声的左右（批次 #24）：StereoPanner 挂在 lap 自己的干路尾端，
         风/雨/虫仍是全园同响（它们本就弥漫）。createStereoPanner 在 Safari 14+
         / 所有现代内核都在；缺席时退回直连 master，音景物无声 —— 不报错、不静默失效。 */
      try {
        lapPan = ctx.createStereoPanner();
        src.connect(lp); lp.connect(am); am.connect(lapG); lapG.connect(lapPan); lapPan.connect(master);
      } catch {
        lapPan = null;
        src.connect(lp); lp.connect(am); am.connect(lapG); lapG.connect(master);
      }
      src.start(); lfo.start();
    }
    /* 虫鸣：载波 × 幅度调制。调制振荡器接到 gain 口上（不是 setInterval），
       节拍永远贴着音频时钟走。modDepth 控制颤动深度，cricketG 整体闸门由 tick 拉起。 */
    cricketCarrier = ctx.createOscillator(); cricketCarrier.type = 'triangle';
    cricketCarrier.frequency.value = 4300;
    cricketMod = ctx.createOscillator(); cricketMod.type = 'sine'; cricketMod.frequency.value = 11;
    cricketG = ctx.createGain(); cricketG.gain.value = 0;
    const modDepth = ctx.createGain(); modDepth.gain.value = 0.011;
    cricketMod.connect(modDepth); modDepth.connect(cricketG.gain);
    cricketCarrier.connect(cricketG); cricketG.connect(master);
    cricketCarrier.start(); cricketMod.start();
    /* 蝉鸣：带通白噪当"翅膜"，再用 55Hz 的 LFO **乘**上去做颤动。
       ⚠️ LFO 必须走**独立的 amGain**再接到 cicadaG，不能直接接到 cicadaG.gain ——
       那样当 cicadaG=0 时 LFO 仍在 ±幅度上摆动（负增益 = 反相，照样出声），
       静音就静不干净了。amGain 在 0~1 之间摆，音量闸门由它后面的 cicadaG 掌管。 */
    const cicadaSrc = ctx.createBufferSource();
    cicadaSrc.buffer = buf; cicadaSrc.loop = true; cicadaSrc.playbackRate.value = 1.0;
    const cicadaBp = ctx.createBiquadFilter();
    cicadaBp.type = 'bandpass'; cicadaBp.frequency.value = 4200; cicadaBp.Q.value = 1.2;
    const amGain = ctx.createGain(); amGain.gain.value = 0.5;      // LFO 围绕 0.5 摆动
    const cicadaLfo = ctx.createOscillator(); cicadaLfo.type = 'sine'; cicadaLfo.frequency.value = 55;
    const lfoDepth = ctx.createGain(); lfoDepth.gain.value = 0.5;
    cicadaG = ctx.createGain(); cicadaG.gain.value = 0;
    cicadaSrc.connect(cicadaBp); cicadaBp.connect(amGain); amGain.connect(cicadaG);
    cicadaG.connect(master);
    cicadaLfo.connect(lfoDepth); lfoDepth.connect(amGain.gain);
    cicadaSrc.start(); cicadaLfo.start();
    /* 蛙声：不做连续振荡器，而是按拍调度一串短脉冲（croak()）。
       蛙是"叫一阵、停一阵"的，连续音会立刻听出是合成器。
       蛙住池里：方位跟水声走（批次 #27，_frogPan 贴 _lapPan，不另算）。 */
    frogG = ctx.createGain(); frogG.gain.value = 0;
    try {
      frogPan = ctx.createStereoPanner();
      frogG.connect(frogPan); frogPan.connect(master);
    } catch { frogPan = null; frogG.connect(master); }
    return true;
  }
  /* 纯函数：环境参数 → 各层目标音量。门禁靠它断言"哪一层该响"。 */
  /* 2026-11-24（批次 2 · A）：判据搬进 12a soundPlan（纯函数，node 单测直接断言季节 × 天气 × 时段互斥表）。
     这里只把风场 uniform 折算成 wind01 传过去 —— 原式 uWindGlobal×0.5 + uWindStrength×0.35 逐字未改。
     原各层注释（水声 #12 / 叶鼓 #13 / 风铃 #21 / 鸣虫"安静"判据）随判据一起搬到 12a。 */
  function plan(p){
    return soundPlan(p, { time: ENV.time, season: ENV.season,
      wind01: WIND.uWindGlobal.value * 0.5 + WIND.uWindStrength.value * 0.35 });
  }
  function chirp(){
    /* 按季节权重挑鸟种：冬天只剩山雀，春天画眉多 —— 别一年四季一个叫声 */
    const season = ENV.season || 'summer';
    let total = 0;
    for (const b of BIRD_SPECIES) total += (b.w[season] || 0);
    let pick = BIRD_SPECIES[0];
    if (total > 0){
      let r = Math.random() * total;
      for (const b of BIRD_SPECIES){ r -= (b.w[season] || 0); if (r <= 0){ pick = b; break; } }
    }
    const t0 = ctx.currentTime + 0.02;
    const n = pick.n[0] + ((Math.random() * (pick.n[1] - pick.n[0] + 1)) | 0);
    for (let i = 0; i < n; i++){
      const o = ctx.createOscillator(), g = ctx.createGain();
      const f0 = pick.f0[0] + Math.random() * (pick.f0[1] - pick.f0[0]);
      const t = t0 + i * pick.gap;
      o.type = 'sine';
      o.frequency.setValueAtTime(f0, t);
      o.frequency.exponentialRampToValueAtTime(f0 * (pick.slope + Math.random() * 0.2 - 0.1), t + pick.dur * 0.7);
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(pick.vol, t + 0.03);
      g.gain.exponentialRampToValueAtTime(0.0008, t + pick.dur);
      o.connect(g); g.connect(master);
      o.start(t); o.stop(t + pick.dur + 0.03);
    }
  }
  /* 蛙鸣：3~5 声一组的低频方波短脉冲，组间随机间隔 2.5~7 秒 */
  function croak(){
    const t0 = ctx.currentTime + 0.02, n = 3 + ((Math.random() * 3) | 0);
    const base = 230 + Math.random() * 90;
    for (let i = 0; i < n; i++){
      const o = ctx.createOscillator(), g = ctx.createGain();
      const t = t0 + i * (0.13 + Math.random() * 0.06);
      o.type = 'square';
      o.frequency.setValueAtTime(base * (0.94 + Math.random() * 0.12), t);
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(0.030, t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0008, t + 0.10);
      o.connect(g); g.connect(frogG);
      o.start(t); o.stop(t + 0.12);
    }
  }
  /* 叶鼓：雨点砸芭蕉大叶的低频扑通（批次 #13）。
     短正弦 150~230Hz + 0.15s 指数衰减 —— 大叶是鼓面不是镲片，不要高频。
     音量 0.05 封顶（雨声的 1/3）：它是雨里的点缀不是第二层雨。
     声源方位（2026-12-07 · 花圃粉墙芭蕉）：此前叶鼓**没有声源位置**（直连 master、全园同响），
     园里的芭蕉只是概念上的"雨打芭蕉"。现在每一记都从**离听者最近的那丛芭蕉**发出：
       · 声源表 = leafDrumSpots（台基两侧 8 株 + 花圃东北角 1 株，坐标从两处常量导入，不抄数字）
       · 方位 = spatialPan（与风铃 #26 同口径：离散事件、触发时算定、不平滑），每记自建 StereoPanner
       · 音量**不做距离衰减**：各株一律同一电平（与改动前的全园同响一致），只回答"从哪边来"；
         站进花圃时最近的自然是粉墙那丛（台基最近一株也在 27m 外），pan 就指向东北角。
       · 季节：不另加判据 —— plan().drum 已乘 smoothstep(bananaShow)，冬季冠层收起时**所有**芭蕉
         （含花圃这株，它同受 applyGLBSeason 收冠）一并不敲。
       · 随机流：选源与 pan 是纯算术，不碰 Math.random；drum() 内 Math.random 次数不变（仍是 1 次）。 */
  const _drumSpots = Object.freeze((leafDrumSpots || []).map((s, i) => Object.freeze({ x: +s.x, z: +s.z, name: s.name || ('banana' + i) })));
  let drumCount = 0, _lastDrumPan = 0, _lastDrumSpot = -1;
  function drum(intensity){
    const t0 = ctx.currentTime + 0.02;
    _lastDrumSpot = nearestSpot(_lisX, _lisZ, _drumSpots);
    let out = master;
    if (_lastDrumSpot >= 0){
      const sp = _drumSpots[_lastDrumSpot];
      _lastDrumPan = spatialPan(sp.x - _lisX, sp.z - _lisZ, getViewYaw());
      try { const pp = ctx.createStereoPanner(); pp.pan.value = _lastDrumPan; pp.connect(master); out = pp; } catch { out = master; }
    }
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = 'sine';
    o.frequency.setValueAtTime(150 + Math.random() * 80, t0);
    o.frequency.exponentialRampToValueAtTime(70, t0 + 0.15);
    g.gain.setValueAtTime(0, t0);
    g.gain.linearRampToValueAtTime(0.015 + intensity * 0.035, t0 + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0008, t0 + 0.18);
    o.connect(g); g.connect(out);
    o.start(t0); o.stop(t0 + 0.2);
    drumCount++;
  }
  /* 门禁/控制台查询：给定听者位置会选哪丛芭蕉（与 drum() 同一函数，不出声、不碰随机） */
  function drumSourceAt(x, z){ const i = nearestSpot(x, z, _drumSpots); return i < 0 ? null : { ..._drumSpots[i], index: i }; }
  /* 涟漪声（2026-11-23 · 批次 #22）：点水有涟漪却没声音 —— 主动交互零反馈，最直观的感官缺口。
     合成：短噪声爆过低通 = "噗通"，叠一记 180→90Hz 下滑正弦 = 入水的"咚"。
     三种力度（06f 已按既有参数分好类，这里只管音色与计数）：
       click（strength>1.2）：峰值 0.085、带通 900Hz、有低频尾 —— 投石的反馈要清楚
       drag（kind==='drag'）：峰值 0.018、带通 1.8kHz、无低频尾 —— 划水连发，不能吵
       breach（鱼跃/泳龟）：峰值 0.045、带通 1.2kHz、低频尾减半 —— 生灵破水比投石轻
     雨滴不进这里（音景已有持续的雨声层，再叠每滴一次会把雨夜糊成爆米花）。 */
  let plopCount = 0;
  const plopByKind = { click: 0, drag: 0, breach: 0 };
  let _lastDragPlop = -1e9, _lastPlopPan = 0, _lisX = 0, _lisZ = 26;
  /* 点水声的左右（2026-11-24 · 批次 #25）：#24 只给了持续的水声（lap 层）方位，
     点水/划水/鱼跃这三记**离散**水声还是全园同响 —— 点左边的水、右边也一样响。
     做法与 lap 同源（00c-spatial.spatialPan，同一口径）：spawnRipple 的落点 (x,z)
     相对听者（相机）算 pan，离散事件**不平滑**（左右连点时平滑会把第二记糊掉），
     直接写 panner.pan.value。每个 plop 自建一个 StereoPanner 跟节点同生共死
     （播完 GC，与 chirp 同款；NSURL 老内核没有 createStereoPanner 就直连 master）。 */
  function plop(x, z, kind){
    if (!on || !ctx || ctx.state !== 'running') return;
    /* 拖拽限频（每帧都在水面上划 ⇒ 不限频就是 100 个噪声爆叠成白噪）。
       实测噪声：按住拖动 60fps 每帧都可能 spawnRipple，9s 拖动 ≈ 500 次。
       120ms 最小间隔 = 上限 8.3Hz，听感上是"连续划水"而不是"电钻"。
       ⚠️ 只限 drag：点击/鱼跃是离散事件，人为限频会把真实反馈吞掉。 */
    if (kind === 'drag'){
      const now = performance.now();
      if (now - _lastDragPlop < 120) return;
      _lastDragPlop = now;
    }
    const t0 = ctx.currentTime + 0.008;
    const heavy = kind === 'click', light = kind === 'drag';
    const peak = light ? 0.018 : heavy ? 0.085 : 0.045;
    /* 落点相对听者的方位（_lis* 由 tickPondProximity 每帧记的相机位置，getViewYaw() 同帧刷新） */
    const pan = spatialPan(x - _lisX, z - _lisZ, getViewYaw());
    _lastPlopPan = pan;
    let pp = null;
    try { pp = ctx.createStereoPanner(); pp.pan.value = pan; pp.connect(master); } catch { pp = null; }
    const out = pp || master;
    const src = ctx.createBufferSource();
    src.buffer = _stepNoiseBuf;
    src.playbackRate.value = light ? 1.5 : 0.85;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = light ? 1800 : heavy ? 900 : 1200;
    bp.Q.value = 0.8;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t0);
    g.gain.linearRampToValueAtTime(peak, t0 + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0006, t0 + (light ? 0.10 : 0.24));
    src.connect(bp); bp.connect(g); g.connect(out);
    src.start(t0); src.stop(t0 + 0.28);
    if (!light){
      const o = ctx.createOscillator(), og = ctx.createGain();
      o.type = 'sine';
      o.frequency.setValueAtTime(180, t0);
      o.frequency.exponentialRampToValueAtTime(90, t0 + 0.18);
      og.gain.setValueAtTime(0, t0);
      og.gain.linearRampToValueAtTime(peak * 0.55, t0 + 0.015);
      og.gain.exponentialRampToValueAtTime(0.0006, t0 + 0.22);
      o.connect(og); og.connect(out);
      o.start(t0); o.stop(t0 + 0.24);
    }
    plopCount++;
    if (kind in plopByKind) plopByKind[kind]++;
  }
  function lastPlopPan(){ return +_lastPlopPan.toFixed(3); }
  bindRippleSound((x, z, kind, strength) => plop(x, z, kind === 'drag' ? 'drag' : strength > 1.2 ? 'click' : 'breach'));
  /* 廊下风铃：五声音阶高频 ping + 非谐泛音（金属味）+ 1.1s 长衰减。
     基频 C7~A7 随机挑（2112/2349/2637/3136/3520），泛音 ×2.76（铜管非谐列）音量约 1/4、
     ×5.40 音量约 1/10 —— 三个正弦叠出"叮"而不是"哔"。峰值 0.022（比鸟叫还轻一档，
     风铃是远处廊下传来的）。触发瞬时建节点，播完 GC（与 chirp/croak/drum 同款）。
     方位（批次 #26）：铃挂在游廊最长的那段东廊中点 (24, 6.6)（08-assemble 游廊路径里
     (24,-1.8)→(24,15) 一段的中点；廊子 38m 长，单点只能代表"东边"，但"东还是西"
     恰恰是 pan 唯一要回答的问题）。三个泛音共享一个 Panner，同生共死。 */
  const CHIME_SCALE = [2112, 2349, 2637, 3136, 3520];
  const CHIME_POS = { x: 24, z: 6.6 };
  let chimeCount = 0, _lastChimePan = 0;
  function chime(){
    if (!on || !ctx || ctx.state !== 'running') return;
    const t0 = ctx.currentTime + 0.02;
    const pan = spatialPan(CHIME_POS.x - _lisX, CHIME_POS.z - _lisZ, getViewYaw());
    _lastChimePan = pan;
    let pp = null;
    try { pp = ctx.createStereoPanner(); pp.pan.value = pan; pp.connect(master); } catch { pp = null; }
    const out = pp || master;
    const f0 = CHIME_SCALE[(Math.random() * CHIME_SCALE.length) | 0] * (0.99 + Math.random() * 0.02);
    const parts = [[1, 0.022], [2.76, 0.006], [5.40, 0.0022]];
    for (const [mult, vol] of parts){
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.type = 'sine';
      o.frequency.setValueAtTime(f0 * mult, t0);
      g.gain.setValueAtTime(0, t0);
      g.gain.linearRampToValueAtTime(vol, t0 + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0006, t0 + 1.1);
      o.connect(g); g.connect(out);
      o.start(t0); o.stop(t0 + 1.15);
    }
    chimeCount++;
  }
  function lastChimePan(){ return +_lastChimePan.toFixed(3); }
  /* ── 脚步声（2026-11-22 · 美术批次 #17）───────────────────────────────
     走模式是第一人称、却是**无声**的：画面在走、耳朵告诉你在飘。
     合成方案：短噪声爆（40~70ms）+ 带通滤波按地面材质换音色 ——
       · 石板步道（makePaving 那块 20×2.6 @ z=-7.9）：2.4kHz 窄带、衰减快 = "嗒"
       · 其它（草地）：700Hz 宽带、衰减慢 = "沙"
     触发由 WALK.state.steps 驱动（每步 +1，每 2 步响一次 = 左右脚），
     音量随步行速度与胜在音景总线上 —— 音景关了就自然没有。
     ⚠️ 不新增节点常驻：每次触发瞬时建 Source+Filter+Gain，播完自动 GC
     （脚步声低频、几十毫秒，建节点的开销远小于常驻 6 个 filter 的 ALU）。 */
  let _lastFootStep = -1;
  /* 2026-11-24（批次 2 · A）：音色参数改由 12a footstepVoice(onStone, 有效湿度, 地面有效积雪) 给 ——
     干地逐值同旧（石 2.4kHz/Q1.8/×1.0/0.055/50ms；草 700Hz/Q0.7/×0.72/0.042/85ms）；
     雪地压低频带 / 慢放 / 收音量 = 闷；积水地另叠一记 3.2kHz 高通短噪 = 带水声（splash 强度）。 */
  let footSplashCount = 0;
  function footstep(onStone){
    const t0 = ctx.currentTime + 0.01;
    const sf = surfaceState();
    const v = footstepVoice(onStone, sf.wet, sf.snowGround);
    const dur = v.dur;
    const src = ctx.createBufferSource();
    src.buffer = _stepNoiseBuf;
    src.playbackRate.value = v.rate;                    // 草地：慢放 = 更闷更散
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = v.freq;
    bp.Q.value = v.Q;                                   // 石板窄（清脆），草地宽（松软）
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t0);
    g.gain.linearRampToValueAtTime(v.gain, t0 + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0006, t0 + dur);
    src.connect(bp); bp.connect(g); g.connect(master);
    src.start(t0); src.stop(t0 + dur + 0.02);
    if (v.splash > 0.02){
      /* 水声层：同一段噪声快放 + 高通，晚 12ms（脚落地后水才溅起），40ms 即收 */
      const s2 = ctx.createBufferSource();
      s2.buffer = _stepNoiseBuf; s2.playbackRate.value = 1.35;
      const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 3200; hp.Q.value = 0.8;
      const g2 = ctx.createGain(), t1 = t0 + 0.012;
      g2.gain.setValueAtTime(0, t1);
      g2.gain.linearRampToValueAtTime(0.032 * v.splash, t1 + 0.006);
      g2.gain.exponentialRampToValueAtTime(0.0004, t1 + 0.045);
      s2.connect(hp); hp.connect(g2); g2.connect(master);
      s2.start(t1); s2.stop(t1 + 0.07);
      footSplashCount++;
    }
    footstepCount++;
  }
  /* 步态推进：由 11-loop 每帧调（walk 激活且音景开时才动）。
     steps 是**单调累加**的移动步数（11a 的 state.steps），取整后每 2 步触发。 */
  function tickFootsteps(steps, x, z, active){
    if (!on || !ctx || ctx.state !== 'running' || !active) { _lastFootStep = -1; return; }
    const pair = Math.floor(steps / 2);
    if (pair === _lastFootStep) return;
    _lastFootStep = pair;
    /* 主步道 20×2.6 @ (0,-7.9) ⇒ 半宽 10 / 深 1.3 */
    const onStone = Math.abs(x) < 10 && Math.abs(z + 7.9) < 1.3;
    footstep(onStone);
  }
  /* ── 池距声场（2026-11-22 · 美术批次 #18 → 2026-11-23 批次 #24 升级为**有左右**）──
     音景此前是"全园同响"：站在南墙根和站在池边，水声一模一样 —— 第一人称里
     这是最出戏的一处。真实园林里水声是**跟着人走**的：近池则水声起，离开就退。
     #18 先做的是"距离增益"（只调音量）；#24 补上**方位**：
       · 声源点 = 池岸椭圆上离听者**最近的那一点**（不是池心 —— 拿池心当声源时，
         站在南岸会听到水从北边飘来，一转头左右还是反的）
       · 方位 → StereoPanner（纯数学在 00c-spatial，node 单测把守）
       · 增益沿用 #18 的曲线口径（贴岸 1.9 → 24m 外 0.55）
     ⚠️ 仍然**不走 PannerNode**：那要给每个声源建 3D 节点 + HRTF，成本高且核显机上
        每帧的 HRTF 卷积是白烧。StereoPanner 只有左右电平差，对"水在左还是右"够用。
     ⚠️ 只调 lap 一层：雨/风/虫是"环境"，不随位置变（它们本就弥漫全园）。 */
  let _lapDistGain = 1, _lapPan = 0;
  const _pondEarOut = { gain: 1, pan: 0, inside: false };   // pondEar 复用输出（每帧调，零分配）
  function tickPondProximity(x, z, active, dt){
    /* 听者位置每帧记（plop 的离散方位用）：放在 ctx 守卫之前 —— 音景没开时也有相机位置，
       开音景第一记点水声就有正确的左右，不必等一帧 tick 跑过。 */
    _lisX = x; _lisZ = z;
    if (!ctx) return;
    let target = 1, panT = 0;
    if (active){
      /* 岸上：最近岸点定方位、24m 处落到 0.55（#18 同一落点）；池内（桥面/汀步）：1.9 居中。
         口径与单测见 00c-spatial.pondEar（2026-11-26 复核：#24 曾把桥上算成"水在东岸"）。 */
      const s = pondEar(x, z, getViewYaw(), _pondEarOut);
      target = s.gain;
      panT = s.pan;
    }
    _lapDistGain += (target - _lapDistGain) * Math.min(1, dt * 1.7);
    _lapPan += (panT - _lapPan) * Math.min(1, dt * 3.2);   // 转头比走动快：τ≈0.31s
    if (lapG) lapG.gain.setTargetAtTime((plan(ENV.cur).lap) * _lapDistGain, ctx.currentTime, 0.25);
    if (lapPan) lapPan.pan.setTargetAtTime(+_lapPan.toFixed(3), ctx.currentTime, 0.12);
    /* 蛙声贴池（批次 #27）：同一份 pan，不另算 —— 蛙就在水里，方位与水声一致是物理 */
    _frogPan = _lapPan;
    if (frogPan) frogPan.pan.setTargetAtTime(+_frogPan.toFixed(3), ctx.currentTime, 0.12);
  }
  function pondProximity(){ return +_lapDistGain.toFixed(3); }
  function pondPan(){ return +_lapPan.toFixed(3); }
  function tick(p){
    if (!on || !ctx || ctx.state !== 'running') return;
    const now = ctx.currentTime;
    const q = plan(p);
    rainG.gain.setTargetAtTime(q.rain, now, 0.5);
    windG.gain.setTargetAtTime(q.wind, now, 0.6);
    cricketG.gain.setTargetAtTime(q.cricket, now, 1.2);
    cicadaG.gain.setTargetAtTime(q.cicada, now, 0.8);
    /* 蛙声是脉冲串：这里只给闸门电平（0 / 满），节奏由下面的调度器拍板 */
    frogG.gain.setTargetAtTime(q.frog > 0 ? 1 : 0, now, 0.4);
    lapG.gain.setTargetAtTime(q.lap * _lapDistGain, now, 0.8);   // 水声（#12）× 池距增益（#18）
    if (q.bird > 0 && performance.now() > birdNext){
      chirp();
      birdNext = performance.now() + (4000 + Math.random() * 9000) / q.bird;   // 冬只剩山雀：bird 0.5 ⇒ 间隔 ×2（批次 2）
    }
    /* 叶鼓调度（批次 #13）：雨越大敲得越密（暴雨 ~250ms 一记、细雨 ~1s 一记），
       时值抖 ±40% —— 等间隔就是鼓机。强度进 drum(intensity) 不进闸门。 */
    if (q.drum > 0 && performance.now() > drumNext){
      drum(q.drum);
      drumNext = performance.now() + (1150 - q.drum * 900) * (0.6 + Math.random() * 0.8);
    }
    if (q.frog > 0 && performance.now() > frogNext){
      croak();
      frogNext = performance.now() + 2500 + Math.random() * 4500;
    }
    /* 风铃调度（批次 #21）：风越大越密（满风 ~2s 一记、起风门槛 ~6.5s 一记），
       时值抖 ±40% —— 等间隔就是风铃机。强度进 chime() 不进闸门（它是事件不是持续层）。 */
    if (q.chime > 0 && performance.now() > chimeNext){
      chime();
      chimeNext = performance.now() + (6500 - q.chime * 4500) * (0.6 + Math.random() * 0.8);
    }
  }
  function setVolume(v){
    vol = Math.max(0, Math.min(1, v));
    if (ctx && master) master.gain.setTargetAtTime(on ? vol : 0, ctx.currentTime, 0.15);
    return vol;
  }
  function toggle(){
    if (!ensure()) return false;
    on = !on;
    ctx.resume().catch(()=>{});          // 无手势环境可能拒绝 resume —— 静默即可，不抛错
    master.gain.setTargetAtTime(on ? vol : 0, ctx.currentTime, 0.25);
    return on;
  }
  /* ── 雷鸣（2026-09-30 电闪雷鸣）──────────────────────────────────────────
     素材是**真实录音**（assets/thunder.mp3，10s / 155KB）：懒加载 + 解码一次；
     一次闪电按"距离"给延迟（0.9~3.6s，闪电在前、雷声在后）、音量随距离衰减、
     低通把远雷压闷、1~3 层错峰叠放 = "紧接着的密集雷鸣"。
     ⚠️ 素材未解码完成时本次直接跳过（不排空枪），下次闪电再试。 */
  let thunderBuf = null, thunderLoading = false, thunderPlays = 0, _lastThunderPan = 0;
  function loadThunder(){
    if (thunderBuf || thunderLoading || !ctx) return;
    thunderLoading = true;
    /* 双轨入口（2026-10-02 · CDN 可选基址）：雷声素材也走 assetUrl。
       CDN 关（默认）：grab(assetUrl(...)) 与旧实现**同一条 fetch 链**（assetUrl 对
       空 base 原样返回，fetch 仍在同一时机发出）；
       CDN 开：withCdnFallback 负责"CDN 取不到（报错/超 60% 预载预算）⇒ 本地路径
       重试一次"，**两次都失败**才落进下面的 catch（thunderLoading 复位，下次闪电再试）。
       thunder.mp3 不在预载清单里，失败不进 settleAsset/替身链 —— 与旧版一致。 */
    const grab = (reqUrl) => fetch(reqUrl)
      .then(r => r.ok ? r.arrayBuffer() : Promise.reject(new Error('http ' + r.status)));
    (ASSET_CDN.base ? withCdnFallback('assets/thunder.mp3', grab) : grab(assetUrl('assets/thunder.mp3')))
      .then(a => ctx.decodeAudioData(a))
      .then(b => { thunderBuf = b; })
      .catch(() => { thunderLoading = false; });
  }
  function thunder(){ return { loaded: !!thunderBuf, plays: thunderPlays }; }
  function playThunder(ev){
    if (!on || !ctx) return 0;
    loadThunder();
    if (!thunderBuf) return 0;
    /* 雷声方位（批次 #27）：ev.sx/sz 是闪电主干**落地端**的世界坐标（12b trunk[10]）。
       pan 在本函数被调的那一刻（= 闪电落下、HOOKS.thunder 同帧）按当时听者位置算定，
       声音在 delay（0.9~3.6s）后才响；其间玩家走动/转头不会再跟（Panner 值是定的）。
       2026-11-26 复核：原注释写"响时算"，与实现不符，按实现改写。三层叠放共享一个 Panner（同一声雷）。 */
    let thunderPan = null;
    if (ev && ev.sx !== undefined && ev.sz !== undefined){
      _lastThunderPan = spatialPan(ev.sx - _lisX, ev.sz - _lisZ, getViewYaw());
      try { thunderPan = ctx.createStereoPanner(); thunderPan.pan.value = _lastThunderPan;
            thunderPan.connect(master); } catch { thunderPan = null; }
    }
    const tOut = thunderPan || master;
    const t0 = ctx.currentTime + Math.max(0, (ev && ev.delay != null) ? ev.delay : 1.2);
    const n = Math.max(1, Math.min(3, (ev && ev.layers) || 1));
    for (let i = 0; i < n; i++){
      const src = ctx.createBufferSource();
      src.buffer = thunderBuf;
      src.playbackRate.value = ((ev && ev.rate) || 1) * (1 + (i - (n - 1) / 2) * 0.11);
      const lp = ctx.createBiquadFilter(); lp.type = 'lowpass';
      lp.frequency.value = ((ev && ev.lp) || 1800) * (i === 0 ? 1 : 0.62);
      const g = ctx.createGain();
      g.gain.value = Math.min(0.9, ((ev && ev.gain) || 0.4) * (i === 0 ? 1 : 0.5));
      src.connect(lp); lp.connect(g); g.connect(tOut);
      src.start(t0 + i * (0.3 + Math.random() * 0.55));
      try { src.stop(t0 + 12); } catch (e) { /* 忽略 */ }
    }
    thunderPlays++;
    return n;
  }
  function lastThunderPan(){ return +_lastThunderPan.toFixed(3); }
  /* 门禁 trigger（chimeNow 同款）：按给定落点立刻打一声雷（delay 0.05s），
     不经过闪电调度 —— 自然雷的落点是随机的，门禁要确定性方位就走这里。 */
  function thunderNow(sx, sz){ return playThunder({ delay: 0.05, layers: 1, gain: 0.4, lp: 1800, rate: 1, at: 0, sx, sz }); }
  return {
    toggle, tick, plan, setVolume, thunder, playThunder, tickFootsteps, tickPondProximity,
    get on(){ return on; },
    get volume(){ return vol; },
    /* 门禁读真实节点电平用（判"接上了"，不判音色） */
    levels: () => ({
      master: +((master ? master.gain.value : 0)).toFixed(5),
      wind:   windG    ? +windG.gain.value.toFixed(5)    : 0,
      rain:   rainG    ? +rainG.gain.value.toFixed(5)    : 0,
      cricket:cricketG ? +cricketG.gain.value.toFixed(5) : 0,
      cicada: cicadaG  ? +cicadaG.gain.value.toFixed(5)  : 0,
      frog:   frogG    ? +frogG.gain.value.toFixed(5)    : 0,
      lap:    lapG     ? +lapG.gain.value.toFixed(5)     : 0,
    }),
    ctxState: () => (ctx ? ctx.state : 'none'),
    footsteps: () => footstepCount,
    footSplashes: () => footSplashCount,   // 批次 2：积水地脚步的"带水声"层实际触发次数
    chimes: () => chimeCount,   // 门禁读：风铃实际触发次数（与 footsteps 同款事件计数）
    chimeNow: () => chime(),   // 门禁 trigger：立刻敲一声（lightningStrikeNow 同款，不等调度器）
    chimePan: () => lastChimePan(),   // 门禁读：最近一声风铃的左右，批次 #26
    plops: () => plopCount,     // 门禁读：涟漪声实际触发次数（批次 #22）
    plopsByKind: () => ({ ...plopByKind }),   // 按类分别计数：全局计数会被园里的鱼跃/泳龟污染
    plopPan: () => lastPlopPan(),   // 门禁读：最近一记点水声的左右，批次 #25
    frogPan: () => +_frogPan.toFixed(3),   // 门禁读：蛙声当前左右（贴池岸，与 pondPan 同源），批次 #27
    thunderPan: () => lastThunderPan(),   // 门禁读：最近一声雷的左右，批次 #27
    drums: () => drumCount,   // 门禁读：叶鼓实际触发次数（2026-12-07）
    drumNow: (intensity = 0.6) => { if (on && ctx && ctx.state === 'running') drum(intensity); return drumCount; },   // 门禁 trigger：立刻敲一记（不等雨调度器）
    drumPan: () => +_lastDrumPan.toFixed(3),   // 门禁读：最近一记叶鼓的左右
    drumSpot: () => (_lastDrumSpot < 0 ? null : { ..._drumSpots[_lastDrumSpot], index: _lastDrumSpot }),   // 最近一记从哪丛芭蕉发出
    drumSources: () => _drumSpots.map(s => ({ ...s })),   // 叶鼓声源表（台基 8 + 花圃 1）
    drumSourceAt,   // (x, z) ⇒ 该位置会选中的芭蕉
    thunderNow,   // 门禁 trigger：按给定落点立刻打一声（自然雷落点随机，门禁要确定性方位走这里）
    pondProximity,
    pondPan,   // 门禁读：水声当前左右（-1 全左 / +1 全右），批次 #24
    species: () => BIRD_SPECIES.map(b => ({ name:b.name, f0:b.f0, n:b.n, slope:b.slope })),
  };
}
