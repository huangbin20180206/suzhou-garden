// 12l-time-season.js — 环境三轴的两张纯数据表：时段预设 ENV_TIME（晨/午/暮/夜）与季节预设 ENV_SEASON（春/夏/秋/冬）
//   （2026-12-18 硬化批十四，从 12a-presets.js 原样搬出：原 L420–636 共 217 行 + 原 L211 的 DUSK_WARM 一行，逐字节未改）。
//
// 为什么单独成文件：两张表是「预设值」本身 —— 一组扁平的标量/hex 颜色通道，零 import、零函数、无顶层副作用；
//   12a-presets 剩下的合成规则（composeEnv / resolveEnv / paramsAtHour / …）只读它们。
// 依赖方向：12a-presets → 本模块（零依赖），无环；ENV_TIME / ENV_SEASON 仍一律经 12a 门面转出，调用方零改动。
// DUSK_WARM（?duskwarm=0 关闭暮色暖调）：原本在 12a 的 L211 定义、只被 ENV_TIME 的 dusk 档引用一次，随表搬来、在本文件保持私有。

const DUSK_WARM = (() => { try { return !/[?&]duskwarm=0\b/.test(typeof location !== 'undefined' ? location.search : ''); } catch { return true; } })();

export const ENV_TIME = {
  morning: { label:'晨',
    sunColor:0xFFD2A0, sunIntensity:1.05, sunPos:[58, 20, 26],
    ambColor:0x9CB0C6, ambIntensity:0.58,
    hemiSky:0xD8E4F0, hemiGround:0x6E7A50, hemiIntensity:0.42,
    fillColor:0xBCCFE0, fillIntensity:0.40,
    /* F4 二轮校准：旧 mid #E4D6C6 是暖米色，新渐变在低视角（hh≈0.14）下中腰
       已接管 75% → 整片晨天成奶米色、蓝全丢。中腰改淡蓝灰 #C6D6E2，
       暖色只压地平线一窄条；云量 0.96→0.62 透出天蓝。 */
    skyTop:0x93B0CE, skyMid:0xC6D6E2, skyHorizon:0xF0DFC8, sunDisk:0xFFE7BC,
    cloudTint:0xFBF3E8, cloudAmount:0.62,
    fogColor:0xE6E0D4, fogDensity:0.0088, exposure:1.06,
    bloomStrength:0.36, bloomRadius:0.52, bloomThreshold:1.00, gtaoBlend:0.85,
    grade:{ contrast:0.13, saturation:1.02, split:0.30, vignette:0.38, warm:0xFFF2E0, cool:0xE6EEFF },
    /* 活雾三键（仅 mist 天气生效，见 applyWeatherTo）：晨 = 大雾裹正堂 ——
       mistMul 再乘雾密度、正堂雾团最浓、竹林雾团只留一线。 */
    starAmount:0.0, lamp:0.0, mistMul:1.45, bankHall:0.55, bankBamboo:0.12, bankBridge:0.25, bankRockery:0.50, bankPond:0.55,
    /* dawnHumid（2026-11-24 · 批次 2 · B）：晨间辐射雾的空气含水量（只此一档非零），进 airHumidity。
       只喂远山谷雾 / 水面反射这两个没有时段通道的地方 —— 晨雾的雾密度早已在本预设的 fogDensity 里（0.0088 vs 午 0.0052）。 */
    dawnHumid:0.35,
    rainbowMul:1.20 },   // 晨（第八轮）：背景冷、虹本就跳得出，只微抬防"太淡"
  noon: { label:'午',
    /* F8 光照"晴感"再平衡（2026-09-21 · 三张正午样张一致指出"像阴天"）：
       原 sun1.12 / 环境 amb.50+hemi.35+fill.32=1.17 —— 直射仅占 49%，阴影被环境光
       稀释，读起来柔和泛灰、无烈阳感。改 sun 1.22、环境降到 .42+.30+.26=.98：
       总强度 2.29→2.20（微降 4%，亮度基本不变），直射占比 49%→55% ——
       阴影更深、形体更利落，正午才像"晴"。只动 noon，不碰 morning/dusk/night。 */
    sunColor:0xFFF6E2, sunIntensity:1.22, sunPos:[42, 56, 30],
    ambColor:0x8899AA, ambIntensity:0.42,
    hemiSky:0xE8ECEA, hemiGround:0x6B7B52, hemiIntensity:0.30,
    fillColor:0xBCD2E0, fillIntensity:0.26,
    /* F7 二轮：俯视机位可见天空带在 h≈0.50~0.72（horizon→mid 过渡），
       mid #D2DCE4 太淡，整条带读成灰白。mid 换成明确些的天蓝，
       天顶同步加深半档，白墙上方终于"有天"。暮色走自己的暖 mid，不受影响。 */
    /* F7 三轮（实测俯视机位）：画面顶端 hh≈0.14，天空带本该是 mid 天蓝，
       但 cloudAmount 0.88 的近白 FBM 云把它整片盖成灰白 —— 天不蓝、建筑蒙纱。
       云量降到 0.58，mid 加深半档、horizon 染极淡青，曝光回到 1.00，
       grade 对比/饱和微提；草色本来就够艳，不能再猛加饱和。 */
    skyTop:0x8FB2D4, skyMid:0xADCBE6, skyHorizon:0xDCE7EC, sunDisk:0xFFF3D8,
    cloudTint:0xF6F9FC, cloudAmount:0.58,
    /* fogDensity 0.0052（F7 后回归校准）：晴午仍保持四时段里最通透一档；
       薄雾天气 fogMul 1.30 后 =0.0068，正好落进 smoke 断言的 (0.0062,0.0085)
       可读窗口 —— 旧值 0.0046 叠雾只有 0.0060，雾天与晴天拉不开差距。
       ⚠️⚠️ 2026-10-03 V-1：fogColor 0xDCE3E2 → 0xC6CCCB（lum 0.885 → 0.80）。
       上一笔量证锁定"上幅白带"的机制是 **fogColor(0.884) 与 skyHorizon(0.898)
       只差 1.4%**，而 176m 处 Exp2 吃 57% ⇒ 最远层远山被混进一个"与天空同值"的
       颜色，脊线咬不住天（hill-guard 中位 −7.21，加密远山后跌到 −3.43）。
       试过两条路都不通：① applyEnv 里把"雾色≤天光"的钳制扩到全天候 —— 收益 1 lum、
       打破 mist-guard §1 的白天保证（上一笔已回退）；② 压最远层固有色 —— 脊线九成
       是雾色，压 25% 只暗 1.9 lum。
       ⇒ 动**参数本身**而不是加钳制：正午雾色压 10%，远层脊线咬天回到 ~12 lum。
       近园不受影响（20~40m 处雾贡献只有 1~3%，改的是 176m 外那圈）；
       mist-guard §1 断言的是"scene 雾色 = 参数雾色"，两边一起改、判据不受影响。
       与 skyHorizon 的差从 1.4% 拉到 ~10%，"山与天同值"的根源解除。 */
    fogColor:0xC6CCCB, fogDensity:0.0052, exposure:1.00,
    bloomStrength:0.26, bloomRadius:0.50, bloomThreshold:1.02, gtaoBlend:0.85,
    /* vignette 0.50→0.32（2026-11-21 美术批次 #4）：正午光该通透，
       0.50 的暗角把四角压闷——晨午是"看景"，暮夜才是"氛围"。
       暮 0.56/夜 0.55 保持不动。改的只是 preset 数值，运行链路不变。 */
    grade:{ contrast:0.25, saturation:1.12, split:0.24, vignette:0.32, warm:0xFFF6E8, cool:0xE2EEFF },
    /* 2026-09-28 二轮（老黄："中午几乎就没有了，不能没有，只是淡一点"）：mistMul
       0.82→1.10（有效 1.98，晨 2.61 的 ~76%——比晨淡、但明显有雾）；雾团也留三成
       而不是归零（bankHall 0.28 / bankBamboo 0.22）。 */
    starAmount:0.0, lamp:0.0, mistMul:1.10, bankHall:0.28, bankBamboo:0.22, bankBridge:0.15, bankRockery:0.20, dawnHumid:0, bankPond:0.10,
    /* rainbowMul 1.35（第九轮）：正午背景最亮，同一 alpha 下彩带的差分最小 ——
       半透明彩纱化（alpha 0.80→0.66）之后 noon 峰值差实测只有 72/765（门禁线 90），
       正午恰好是老黄最常看效果的时刻 ⇒ 只给正午相对加浓，晨/暮各自的补偿不变。 */
    rainbowMul:1.35 },   // 午：淡一档但仍见雾
  dusk: { label:'暮',
    sunColor:0xFFA45C, sunIntensity:1.00, sunPos:[-56, 15, 30],
    ambColor:0x6E7B96, ambIntensity:0.44,
    hemiSky:0xC6A98E, hemiGround:0x5A5240, hemiIntensity:0.36,
    fillColor:0x8FA8C8, fillIntensity:0.34,
    /* 暮色三停（2026-09-21 走查 F4，二轮按实测俯视机位校准）：默认机位画面顶端
       h≈0.53，可见天幕几乎全是 horizon 区 —— 旧值 #EFB983 芒果橙把整片天染黄，
       0.95 云量的 #F6D4A8 橙云再补一刀。现在 horizon 压成低亮度陶土暖灰 #D0AC86
       （橙味保留、饱和度砍半），中腰换成更中性的灰褐 #BCAEA4，云染成暗暖灰
       #C9B39A（暮色云底本就该比天暗），天顶灰青蓝不变；真正的橙只留在日轮方向。 */
    /* 暮色中腰「粉霞」（2026-12-14 · polish23 · 老黄"暮色天幕偏灰"）：skyMid #B4AEAE 中性灰 → #C4A8A0 淡藕粉，
       亮度几乎不变（luma 175→173）。只动中腰：hillAmb 只读 skyTop/skyHorizon 均值（见 12-env），远山明暗与
       mist/hill 门禁的量不受影响；水面 uSkyMid 反射随之带一丝余霞。?duskwarm=0 回旧灰。 */
    skyTop:0x6A7A9A, skyMid:DUSK_WARM ? 0xC4A8A0 : 0xB4AEAE, skyHorizon:0xC9A072, sunDisk:0xFFC070,
    /* 暮色云量从 0.95 降到 0.50，云染浅暖灰：FBM 云在旧值下几乎铺满可见天幕。
       注意云不能染暗 —— 实测暗云色被 FBM 大软斑铺成"浓烟带"；暮色高空云
       仍被余辉照亮，该比中腰略亮、带一丝暖。 */
    cloudTint:0xC2B6A8, cloudAmount:0.50,
    /* F5（2026-09-21 走查二轮）：雾色去橙改低饱和暖灰，密度基数 0.0074
       （秋 fogMul 1.18 后 ≈0.0087，旧版同组合是 0.0120）—— 远山仍蒙雾，
       但中景不再被整片染暖。 */
    fogColor:0xCEC2B0, fogDensity:0.0074, exposure:1.00,
    bloomStrength:0.46, bloomRadius:0.58, bloomThreshold:0.94, gtaoBlend:0.92,
    /* saturation 1.04→0.97：暮色草地旧值下仍是高饱和翠绿，整体去艳半档，
       让暮色统一在灰暖调里。 */
    grade:{ contrast:0.20, saturation:0.97, split:0.42, vignette:0.56, warm:0xFFE4C0, cool:0xC8D8F0 },
    starAmount:0.0, lamp:0.25, mistMul:1.30, bankHall:0.14, bankBamboo:0.55, bankBridge:0.50, bankRockery:0.30, dawnHumid:0, bankPond:0.22,
    /* rainbowMul（2026-10-02 第八轮）：暮色暖橙天幕会把虹的橙红段"同化"掉
       —— 同样的浓度晨/午一眼可见、暮里却融进余晖（1.45 倍时冻结帧 A/B 仍有
       6064px 差分，但单图判读完全读不出）。暮是雨后彩虹最经典的时刻，抬到 2.2
       ——"夸张感"的来源是弧宽 45°+双道+发光感，这三样第八轮已收掉，
       单纯浓度回补不会回到"夸张"（晨/午不动：它们背景冷、虹本来就跳）。
       夜里 starAmount 门控归零，键只做占位。
       第十轮随 shader（亮度 ×0.95→1.35、alpha 0.66→0.50、弧宽收到 62~118°）
       一并下调到 1.5：虹整体提亮之后暮色不再需要那么高的浓度补偿（2.2 会重新偏艳）。 */
    rainbowMul:1.50 },  // 暮：雾复起，这回沉在竹林
  night: { label:'夜',
    sunColor:0xA8BEE0, sunIntensity:0.38, sunPos:[-34, 52, -22],
    /* 幽而不黑（2026-09-21 方案 n1，两轮收敛）：
       一轮 amb 0.20→0.27/hemi 0.15→0.21/fill 0.12→0.16/exposure 1.05→1.10，
       全景终拍仍是"欠曝的暗"：墙灰闷、游廊内部死黑、石竹沉底。
       二轮加月光方向感（sun 0.26→0.38，让瓦/墙/水面吃得到月光棱线），
       amb/hemi/fill 再抬一档，曝光 1.14、对比 0.15 —— 暗部透气、月光成影，
       而 ambColor 仍是暗蓝（0x2C3852），月夜冷调不破。 */
    ambColor:0x2C3852, ambIntensity:0.33,
    hemiSky:0x2A3A58, hemiGround:0x1A1E18, hemiIntensity:0.26,
    fillColor:0x30405E, fillIntensity:0.19,
    skyTop:0x0B1220, skyMid:0x182336, skyHorizon:0x24304A, sunDisk:0xDCE6F8,
    cloudTint:0x4A5878, cloudAmount:0.55,
    /* 雾 0x141C2A→0x182230：夜雾提一档成蓝灰（lum 0.107→0.129，仍低于
       applyEnv 的雾色上限 0.15），远山不再被纯黑雾吞死。
       exposure 1.05→1.14：ACES 中间调整体抬档 —— 月盘峰值 0.56×1.14≈0.64，
       仍在 bloom 阈值 0.90 之下，不引发月晕复发。 */
    fogColor:0x182230, fogDensity:0.0092, exposure:1.14,
    /* bloom 收敛（2026-09-21 月面对拍像素扫描）：旧 strength 0.62 / radius 0.62
       把月盘（即使压暗后）与灯芯糊成半径百余像素的光团。radius 收到 0.46、
       strength 0.50、threshold 0.90 —— 灯笼芯仍泛暖晕，但不再大面积洗白夜空。 */
    bloomStrength:0.50, bloomRadius:0.46, bloomThreshold:0.90, gtaoBlend:1.00,
    /* contrast 0.22→0.15：S 曲线对暗部的压黑逐轮退档（0.22→0.18→0.15），
       与 amb 提亮配套，暗部层次（墙裙/瓦当/石阶）不再糊死。 */
    grade:{ contrast:0.15, saturation:0.92, split:0.34, vignette:0.55, warm:0xE8D8C0, cool:0x9FB8E0 },
    /* 夜 mistMul 0.72 ⇒ 有效雾系数 1.8×0.72≈1.30，与旧版常数持平：night+mist 的画面
       与 mist-guard 的水位完全不动（夜里不加浓，画面别变脏）。 */
    starAmount:1.0, lamp:1.0, mistMul:0.72, bankHall:0.08, bankBamboo:0.08, bankBridge:0.30, bankRockery:0.08, rainbowMul:1.00, dawnHumid:0, bankPond:0.10 },
};

/* ── 季节预设 ──
   季节只写「与时段无关」的那部分：植被色调 / 存在性 / 动物行为，
   外加少量对时段结果的乘性修正（光强、雾、饱和）。
   植被色调采用「保留明度的换色」（见 addSeasonTint）：tintMix=0 表示完全保留原色。 */
/* ⚠️ 2026-10-30 起，花 / 叶 / 果这些**物候存在性**键（lotusShow / lilyShow / wisteriaShow / lotusBud·Bloom·Pod /
   peach*Show / plumBlossomShow 等）**不再写在季节表里**：它们由 12g-phenology 的按旬花历曲线按
   ENV.doy（季节按钮背后的年内日序）算出，见 composeEnv。旧值（春荷 0.05、秋梅 0.15、夏秋紫藤 1.0/0.35、
   秋桃果 0.7……）正是"反季花事"的来源（审查 B1）。下面各季残留的注释保留作沿革说明。
   季节表仍管：色调、光强/雾/饱和修正、柳竹叶量、芭蕉/苇、动物、陈设（帘/挂画）。 */
export const ENV_SEASON = {
  spring: { label:'春',
    sunMul:1.00, ambMul:1.00, hemiMul:1.00, fogMul:0.94, satMul:1.03,
    tinGrass:0x9CC85E, tinBamboo:0xAED078, tinLeaf:0x8ECB58, tinReed:0x9CC86A,
    tinWillow:0xB4D47C, tinLily:0x3E7A34, tinLotus:0xF2C7D4, tinWisteria:0x9B6FC4,   // 春：垂柳新芽淡绿（用户常识反馈）
    tinBanana:0x62B054, tinTrunk:0x3B2A1E, tintMix:0.50,
    bananaShow:0.9, reedShow:0.85, willowLeaf:0.38,   // 春：柳帘均匀变疏=新芽初绽（38%+洗牌）
    /* 荷花三态（2026-10-24 · 老黄："没有含苞待放和花谢结蓬的状态，按春夏秋三季合理处理"）：
       春 = 小荷才露尖尖角（花苞为主，零星初绽）｜夏 = 盛花期（盛开为主 + 少量花苞续期）
       ｜秋 = 花事将尽（莲蓬为主 + 零星晚花）｜冬 = 三态全收（残梗也不留，池面交给冬柳倒影）。
       ⚠️ lotusShow 保留（池心程序化荷花/莲蓬仍走它），三键只管池边 12 株三态 GLB。 */
    /* 竹叶季节叶量（2026-09-16 用户："初春先抽竿长叶、夏要茂密"）——
       系数×基数（12~21 片/枝）＝绝对量。夏 1.0 ≈ 4.2 万片（茂密）；
       春 0.28 ≈ 1.2 万片（初春抽竿后刚长叶，绝对量与旧版春一致）；
       秋 0.43 ≈ 1.8 万片（微落）；冬 0.33 ≈ 1.4 万片（常绿稍疏） */
    bambooLeaf:0.28, koiSpeed:1.0, dragonflyShow:0.35, turtleShow:1.0, gooseShow:1.0,   // 春：大雁北迁过境
    /* 春：先花后叶。花满树、叶始萌（15% 刚抽的嫩芽），落花初落 —— 桃是先花后叶树种 */
    // 梅：红梅冬末春初还在开，春天留一半
    blindShow:0, scrollCoolShow:1, scrollWarmShow:0 },      // 春：帘未挂；堂内青绿山水
  summer: { label:'夏',
    sunMul:1.00, ambMul:1.00, hemiMul:1.00, fogMul:1.00, satMul:1.00,
    tinGrass:0xFFFFFF, tinBamboo:0xA8C46A, tinLeaf:0x4E8C36, tinReed:0x3F6B34,
    tinWillow:0x5E9638, tinLily:0x3E7A34, tinLotus:0xF2C7D4, tinWisteria:0x9B6FC4,   // 夏：翠绿繁茂（用户常识反馈）
    tinBanana:0x4F9440, tinTrunk:0x3B2A1E, tintMix:0.0,
    bananaShow:1.0, reedShow:1.0, willowLeaf:1.0,
    // 夏：盛花期（三态一次只开一种，靠过渡插值完成"苞→花"）
    bambooLeaf:1.0,
    koiSpeed:1.0, dragonflyShow:1.0, turtleShow:1.0, gooseShow:0.0,   // 夏：无雁（盛夏非迁徙季）
    /* 夏：花落尽、桃结果（叶茂果生，落花也快被扫净只余淡痕） */
    // 梅：夏季无花（骨相仍在）
    blindShow:1, scrollCoolShow:1, scrollWarmShow:0 },  autumn: { label:'秋',   // 夏：帘垂下遮阳
    sunMul:0.97, ambMul:0.95, hemiMul:0.96, fogMul:1.18, satMul:1.06,
    /* 秋竹叶：0xD8A94E（绿度 −47，金黄）→ 0x93A656（绿度 +19，转暗的秋绿）。
       ⚠️ 与冬季同一处数据错误的**遗留副本**：当年只修了竹竿通道 tinBamboo
       （见 winter 段注释），漏了竹叶通道 tinLeaf —— 而竹叶正是画面上竹子的主体。
       竹是**常绿**植物，秋不黄（黄=枯死），秋天该是"比夏暗、比冬绿"的中间档；
       原值把秋竹染成金黄，冬天换回橄榄（+2），于是"秋黄→冬返绿"。
       修完绿度阶梯：夏 +62 → 秋 +19 → 冬 +2，单调下降。 */
    tinGrass:0xC2AE66, tinBamboo:0xBCBE72, tinLeaf:0x93A656, tinReed:0xC4AC6E,
    tinWillow:0xDCAE52, tinLily:0x6E8A3E, tinLotus:0xE0B894, tinWisteria:0xB08858,
    tinBanana:0xA89E54, tinTrunk:0x3B2A1E, tintMix:0.76,
    bananaShow:0.7, reedShow:1.0, willowLeaf:0.72,
    // 秋：花事将尽（莲蓬挂果，花谢）
    bambooLeaf:0.43,
    koiSpeed:1.0, dragonflyShow:0.35, turtleShow:1.0, gooseShow:1.0,   // 秋：大雁南迁过境
    /* 秋：桃叶转黄（tinLeaf）、果渐疏（快被摘/落尽），花/落花早没了 */
    // 梅：深秋只有极少数早花（腊梅含苞）
    blindShow:0.35, scrollCoolShow:0, scrollWarmShow:1 },    // 秋：帘卷起；换秋山
  winter: { label:'冬',
    sunMul:0.88, ambMul:0.93, hemiMul:0.94, fogMul:1.28, satMul:0.70,
    /* ⚠️ 冬季植被色**必须比秋季更灰**，这是之前的数据错误：
       旧值 竹 0x8E9A6E（绿度 +12）vs 秋 0xBCBE72（绿度 +2）——
       冬季的绿分量反而比秋季更高，于是"秋天黄了、冬天又绿回来"。
       柳叶更夸张：秋 0xDCAE52（绿度 −46，明显偏黄）vs 冬 0x828458（绿度 +2，转绿）。
       现在统一压成**低饱和的灰绿／灰黄**（绿度 ≤ 3，亮度维持原量级），
       与冬季 satMul 0.70 的降饱和叠加后是"枯槁"而不是"返青"。 */
    tinGrass:0x8E8874, tinBamboo:0x9C9878, tinLeaf:0x7C7E5E, tinReed:0x958E72,
    tinWillow:0xA08C66, tinLily:0x6A6850, tinLotus:0xAAA096, tinWisteria:0x8A7A68,
    tinBanana:0x9C8A58, tinTrunk:0x4A4038, tintMix:0.72,   // 芭蕉冬色提亮：0x87805A→0x9C8A58（旧色偏暗被环境绿反射洗成橄榄绿，枯黄读不出来）
    // 紫藤花期是开春四五月（见交接文档来源），冬季不该有花；藤枝走 MAT.bark，不受这里影响
    // 冬季水面不留绿：水草(MAT.reed)整片收掉，否则池面在冬天还浮着一簇簇绿草
    bananaShow:0.0, reedShow:0.0, willowLeaf:0.0,
    // 冬：三态全收（枯梗也不留；池面交给冬柳与白雪）
    /* 冬：芭蕉叶幕枯落（多年生草本，假茎宿存——第九轮用户常识反馈）；
       柳叶**掉光**（垂柳是落叶乔木，裸枝过冬——2026-09-19 老黄科学反馈；
       0.02 是旧"变稀"思路残留，164 片残叶肉眼仍读作"挂着"）。 */
    bambooLeaf:0.33,   // 冬：竹常绿但疏（不落叶，只是密度回落）
    koiSpeed:0.42, dragonflyShow:0.0, turtleShow:0.0, gooseShow:0.0,   // 冬：无雁（越冬地不在此）
    /* 冬：桃树落叶，裸枝过冬（同冬柳）——叶落尽、无花无果无落花 */
    /* ⚠️ 梅 = 冬天的**唯一花事**（老黄："给冬天增加一点色彩，特别是'银装素裹'的场景下"）：
       冬 1.0 —— 满树花。这一档是"梅兰竹菊"第一次真正参与画面，别被任何天气通道压掉：
       雪景要显色 ⇒ 梅的花材质不登 SNOW_COVER_MATS（否则会被雪盖成白片）。 */
    blindShow:0, scrollCoolShow:0, scrollWarmShow:1 },       // 冬：帘撤下；堂内雪意
};
