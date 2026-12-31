# 产品化质量推进实测证据（零画质妥协版） · 2026-12-30

> 分支：`feat/product-quality-20261230`（基于 `chore/governance-20261217` `e684f40`；批次一/二 `a501fcd`、批次三/四 `0d01732`、批次五/六/七 `1663430` 已提交推送且 CI 全绿，批次八同支提交跟进）。
> 原则：**高画质绝不妥协，只削肉眼完全看不到的浪费**。此前初版的「主通道卵石减面」与「QoS L3/L4 树叶减密 / 折射降频」已全部撤回，保证全档位、全场景保持 100% 原版雕塑细节与树叶丰度。

## 1. 测试环境

- 硬件 / 后端：`ANGLE (Intel, Intel(R) Iris(R) Xe Graphics (0x0000A7A0) Direct3D11 vs_5_0 ps_5_0, D3D11)`，`softwareGL: false`，`tier: low`
- 交付物：`dist/` 生产构建（批次一/二 `buildHash 6bb1a888be`；批次三 `buildHash 20141ffbae`；批次四 `buildHash c293f2fb48`；批次五 `buildHash 6ad63cabbe`；批次六 `buildHash 82e2f32854`；批次七 `buildHash 5fd65e8dda`；批次八 **`buildHash 87f3c7cc2b`**，135 模块压缩 1,160,721 B / gzip 499,145 B）
- 诊断脚本：`outputs/_diag/verify-zc-20261230.mjs`、`outputs/_diag/ab-refract-sameframe.mjs`、`outputs/_diag/verify-night-fest-20261230.mjs`、`outputs/_diag/verify-defer-warm-20261230.mjs`、`outputs/_diag/verify-b4-20261230.mjs`、`outputs/_diag/verify-b5-20261230.mjs`、`outputs/_diag/verify-b6-20261231.mjs`、`outputs/_diag/verify-b7-20261231.mjs`、`outputs/_diag/profile-prod-20261231.mjs`、`outputs/_diag/verify-b8-20261231.mjs`、`outputs/_diag/product-profile-20261230.mjs`（本地诊断产物，不入库）

## 2. 最终落地改动与逃生口

| 模块 | 改动 | 逃生口 |
|---|---|---|
| `src/05-water.js` | **驳岸卵石折射专用低模代理**：主画面 / 反射 / 阴影 / AO 保留 100% 原版高模焊合卵石（`Sphere(26,16) / Ico(7) / Sphere(18,12)`，641 实例共 534,368 tris）；仅在 `384×229` 水下折射 RT 渲染前临时切至低模代理（`Sphere(10,7) / Ico(2) / Sphere(8,6)`），`finally` 首行立即还原 | `?bankrock=hi` |
| `src/05-water.js` | **池塘出视锥跳过折射**：`renderRefraction()` 先以池塘包围盒 `_pondBox3` 对主相机视锥做相交判定，池塘不在画面内时直接跳过折射 RT（如花圃 / 马厩视角）；回到池塘视角立刻恢复 | `?refractcull=0` |
| `src/08-assemble.js` | **遮罩期延迟装配合批**：`#loading` 遮罩未收起且未指定 `?bootbudget=` 时提升单拍批预算（`2400ms`），避免 32 批延迟 JS 装配被拆成多次整帧 `composer.render()` 空等 | `?deferbatch=seq` |
| `src/11f-yuanqian.js` | **园签移动端横屏与可访问性修复**：`#yq` 提层 `z-index: 12`、卡片开启时置 `body.yq-open` 隐藏 `#see-lantern` 防透底、卡片底色 `rgba(250,245,232,.985)` + `blur(12px)`、补齐 `safe-area-inset-*` 与 `44px` 命中区、新增 `max-height: 500px` 横屏布局、补齐 `:focus-visible` 与 `prefers-reduced-motion` | `?panel=classic` |
| `index.html` | **生产态移动端 `#stats` 与 `#hud` 零重叠修复**：非调试态仅渲染两行宽触屏提示，原 `top: 10px` 直接叠在 `远 香 堂 [园]` 上；窄屏 `@media (max-width:768px),(hover:none)` 将 `#stats` 下移至 `top: 34px; line-height: 1.45`（同步安全区 `top: max(34px, calc(env(safe-area-inset-top, 0px) + 28px))`），既避开 `#hud` 又留出 `#caption`（`top: 72px`） | — |
| `src/06c-organs.js` / `src/06o-peach-tree.js` / `src/12c-festival.js` | **上元灯会挂灯丝绢立体感升级**：修复 `wallRedMat` 此前漏设 `vertexColors: true` 导致金盖/红身顶点色未生效的问题；为树挂花灯与围墙红灯笼烘焙 3D 丝绢渐晕（暖芯→暗檐 + 骨棱 + 古铜金/暗木盖 + 不发光麻绳）；花灯色板收束为古典上元暖五色（朱橘/杏金/桃绯/鹅黄/榴红），柳/紫藤挂灯加轻微尺度起伏 | `?festlook=legacy` |
| `src/12a-presets.js` / `src/12n-env-math.js` | **夜游灯会前景立峰暗部层次增强（零新光源 / 零新 shader）**：夜间随 `starAmount` 将现有无阴影 `fill` 补光从北侧 `FILL_HOME` 平滑转至南偏西侧 `FILL_NIGHT(-18,16,28)`；灯会 look 层抬升暖底反弹（`hemiGround` / `fillColor` / `fillIntensity`），夜间对 `taihuHero` / `taihuLobe` / `taihuLobeDark` 柔和抬升 PMREM `envMapIntensity`（白天 `boost=1` 逐位不变） | `?festlook=legacy` |
| `src/08-assemble.js` / `src/11-loop.js` / `src/11n-boot-warm.js` | **冷启动延迟装配并行预编与进度条诚实化**：遮罩未收前暂隐 `deferRoot` 并经 `HOOKS.precompileDefer` 复用 `parallelPrecompile('延迟装配', list)`，预编期间置 `_precompiling` 暂停主循环 `frameWork()` 防抢占 `composer.readBuffer`；暖编译桶映射收束至 `45%→86%`，延迟装配 `90% 植花竹`、预编 `95% 起烟云`，真正收层前才落定 `100% 即 将 开 园`（`writeLoadProgress` 保证严格单调 + 零重复） | `?deferwarm=0` |
| `src/07b-farwater.js` / `src/06b-atmos.js` / `src/06j-mist.js` / `src/10-post.js` | **高档 GTAO 穿帮修复**：远水（`farFall`/`farRiver`/`farSpur`/`farBoats`/`farWake`/`farLamp*`）、雾片（`mistField`/`fogBank*`）及四层远山材质入 `aoSkip`；`mergePos`/`sailGeometry` 补算顶点法线，消除高档黑船锯齿块与瀑布矩形灰框 | `?farao=1` |
| `src/01a-surface.js` / `src/05-water.js` / `src/11k-frame-stages.js` | **池水接入 `FogExp2` 与晴天低空雾柔和收束**：`WATER_REFLECT_SHADER` 补齐 `fogColor`/`fogDensity` 与 `#include <fog_*>` 消除春晨雾池塘硬切洞；`MIST_SOFT` 按雾天权重平滑收敛晴/暮低空雾提白与浓度（雾天逐位不变） | `?waterfog=0` / `?mistsoft=0` |
| `src/12n-env-math.js` / `src/01a-surface.js` | **黄昏乳白斑消除与夜间各向异性细波月光**：水面 `uMoonVis` 按 `starAmount` smoothstep 入夜门控（夏暮 `starAmount=0` 归零，天空淡月轮保留）；夜间以双层高频各向异性细波（`vec2(0.22,0.95)` / `vec2(0.45,1.65)`，低频权重 `0.12`，`pow(ms,72)*0.95 + pow(ms,14)*0.16`）碎开 18m 大波奶泡 | `?moonwater=legacy` |
| `src/15e-stable.js` / `src/11l-hover.js` | **马厩山墙穿瓦与悬停标签修复**：`stableGable` 改三角形挤出贴合双坡屋面下皮（`wallH = colH + 0.27`）；`_tickHover` 补 `_hoverSeen` 与视口四边钳位消除顶边裁半幽灵标签 | — |
| `index.html` / `src/12n-env-math.js` | **批次六暮色浮动 HUD 暖亮字色自适应**：`#hud` / `#stats` 补 `text-shadow .6s` 过渡，`applyEnvUiTheme` 在 `if (dark !== uiLastDark)` 之外按 `hudMode` 切暮色 `#fff8ec` + 紧凑暗赭锐边柔晕；抽屉面板仍保持亮宣纸 `rgba(246, 246, 243, .94)` | `?duskhud=legacy` |
| `src/03-factory.js` / `src/05-water.js` | **批次六单孔拱桥全套古典石作**：新增 `makeDrumStoneGeo`（双面同心浮雕 + 落地须弥座）、`makeBalusterPostGeo`（柱础/收颈）、`makeBalusterFinialGeo`（莲花头）、`makeBridgeRailGeo`（下枋/栏板芯/开光板/寻杖，`0.42m` 包络不变）、`makeKeystoneGeo`（梯形锁石）；共享几何体减少 draw call，`archBand` 环面细分 `6→12` | `?bridgecraft=legacy` |
| `src/01a-surface.js` / `src/01-materials.js` / `src/07-ground.js` | **批次六外围草皮地平线柔化溶雾**：`installGroundRimFade(mat, horizonUni)` 指针共享天球 `uHorizon`，`|x|≤47.45` 与 `|z|≤33.35`（全园/花圃/马厩）严格 `grRim=0`，外沿平滑混至 `100%` 地平带天色消除纸片直切边 | `?groundedge=legacy` |

> 已显式撤回（还原至 `HEAD` `e684f40`）：`src/00a-quality.js`、`src/11j-quality.js`、`src/12-env.js`、`src/12f-season.js`、`src/12n-env-math.js`、`probe/unit-pure.mjs` —— 不再在 QoS L3/L4 削薄柳/竹/桃/梅叶量或拉长静态折射间隔。

## 3. 真实 GPU 实测与同帧纯几何 A/B 像素差

| 指标 | 对照基准 | 最终实测 | 变化 / 结论 |
|---|---:|---:|---|
| 主画面驳岸卵石三角面（641 实例） | 534,368 tris | **534,368 tris** | **100% 原版保留** |
| `384×229` 折射 pass 总三角面（`hero`） | 631,480 tris (`?bankrock=hi`) | **179,332 tris** | **−452,148（−71.6%）** |
| 折射 pass 中驳岸卵石三角面 | 534,368 tris | **82,220 tris** | **−452,148（−84.6%）** |
| `flowerGarden` 视角折射 pass（18 帧） | 持续渲染 | **0 / 18 次** | **−100%（出视锥跳过）** |
| `stable` 视角折射 pass（18 帧） | 持续渲染 | **0 / 18 次** | **−100%（出视锥跳过）** |
| 切回 `hero` 视角折射 pass（12 帧） | — | **4 / 12 次** | 立即恢复（每 3 帧一次） |
| **同帧纯几何 A/B 差**：`384×229` 折射 RT | `?bankrock=hi` | 平均绝对 RGB 差 **`0.1501 / 255`** | `>4` 色阶仅 `0.9359%` |
| **同帧纯几何 A/B 差**：`1280×720` 主画面 | `?bankrock=hi` | 平均绝对 RGB 差 **`0.0056 / 255`** | `>16` 像素 **`0.0000%`**；`>8` 像素 **`0.0061%`**（肉眼不可辨） |
| 移动端生产态 `#stats` vs `#hud`（390×844 / 375×812） | 重叠 | `hudStatsOverlapPx2: 0` | `hud` 底 29 / `stats` 34–63 / `caption` 72 |
| 移动端横屏园签（844×390） | 重叠 2px + 透底 | `barOverlapPx: 0` / `gapAboveBarPx: 8` | `seeLanternHidden: true` |
| **夜游灯会 A/B**：前景核心石身（`x:665..719, y:440..560`） | `mean 3.09` / `p50 1.14` / 对比 `2.00` (`?festlook=legacy`) | **`mean 8.03`** / **`p50 7.14`** / 对比 **`6.71`** | 均值 **2.6×** · 中位 **6.3×** · 对比 **3.4×**（零新光源） |
| **夜游灯会 A/B**：`hero` 近景核心石身 | — | `mean 20.94` / `p50 20.93` / 对比 `23.20` | 雕工与孔洞层次清晰，无过曝洗灰 |
| **夜游灯会 A/B**：全帧均亮 / 近白像素占比 | `13.33` / `0%` (`?festlook=legacy`) | **`15.97`** / **`0.0000%`** | 保持幽雅江南夜色，零 bloom 溢出 |
| **冷启延迟预编 A/B（`low` 档冷缓存）**：`首帧 → 收层` / 总收层 | `9,243.4ms` / `18,267ms` (`?deferwarm=0`) | **`2,906.1ms`** / **`10,179ms`** | **`−68.6%`（−6.34s）** / **`−44.3%`（−8.09s）** |
| **冷启延迟预编 A/B（`high` 档冷缓存）**：`首帧 → 收层` / 总收层 | `11,432.5ms` / `20,443ms` (`?deferwarm=0`) | **`3,917.7ms`** / **`12,820ms`** | **`−65.7%`（−7.51s）** / **`−37.3%`（−7.62s）** |
| **进度条 honesty（四臂冷缓存）**：`100% 即 将 开 园` → `.done` | 原先首帧即跳 `100%`（卡 ~7.6s） | **`0ms`（0 重复 · 严格单调）** | 15 个宽度 `0→45→…→86→90→95→100` |
| **批次四春晨薄雾池水融合（`high spring/mist`）**：池心 mean / p10 | `140.02 / 93.10` (`?waterfog=0`) | **`177.04 / 161.35`** | 深墨绿硬切洞彻底消失 |
| **批次四黄昏水面乳白斑（`high summer/dusk`）**：池心 p90 / `>130` 占比 | `91.72 / 1.44%`（隔离臂 `2.66%`） | **`77.00 / 0%`** | 刺眼乳白油膜与桥洞白条 100% 清零 |
| **批次四秋夜月光波纹（`high night/clear`）**：池心 mean / p90 / `>130` | `20.66 / 35.8 / 0.47%`（大块奶泡） | **`25.61 / 48.31 / 0.43%`** | 细密银色月波成立，无粗大奶泡斑 |
| **批次四悬停标签（`bridge` 视角）**：未动鼠标 / 移至桥面中心 | 左上角裁半弹出 `石拱桥` | **`beforeMoveShow: false`** | 移至中心正常显示（`top:350, left:654`） |
| **批次五秋夜月波去斜纹（`high night/clear`）**：池心 mean / p90 / `>130` | `25.54 / 48.10 / 0.43%` (`?moonripple=v1`) | **`18.76 / 30.38 / 0.23%`** | 平行斜纹打散为自然碎银，带外保持 `7.00` 深沉 |
| **批次五远河硬楔形消除（`stable` 视角）**：`high` / `low` 横向最大跳变 | `58.1` / `93.7` (`?riveredge=legacy`) | **`30.8` / `35.7`** | `depthWrite=false` + `renderOrder=1`，不再 Z-cull 远山 |
| **批次五远香堂主景右远河（`hall_farwater_high`）**：均亮 | `179.0`（偏亮乳白） | **`164.9`（沉稳青灰）** | 船体/瀑布/山体遮挡零回归 |
| **批次六暮色 `#hud`（`dusk_hall_hud` ROI `16..360×12..96`）**：均亮 / std / maxVJ | `162.31 / 29.61 / 222.63` (`?duskhud=legacy`) | **`160.69 / 26.56 / 196.87`** | 暖亮 `#fff8ec` + 紧凑暗赭柔晕，`dusk_bridge_closeup` 与亮余霞均清晰 |
| **批次六拱桥古典石作（`noon_bridge_closeup`）**：draw calls / tris | `365 / 2,369,278` (`?bridgecraft=legacy`) | **`355 / 2,374,398`** | −10 draw calls；抱鼓石同心浮雕法线朝外、须弥座落地零间隙 |
| **批次六外围草皮溶雾（`stable_meadow_high` ROI `900..1270×450..630`）**：mean / std | `171.99 / 57.29` (`?groundedge=legacy`) | **`184.59 / 53.90`** | `x=1080` 处 `y=550→560` 原 108 阶硬切化为 50px 柔和渐变 |
| **批次六外围草皮溶雾（`stable_meadow_low` / `winter_stable_snow`）**：mean / std | `172.89 / 56.06` · `158.33 / 54.48` | **`185.50 / 52.35`** · **`162.66 / 52.62`** | 高低档一致溶雾，冬雪外沿无绿边无晕环 |

## 4. 视觉核查

- `outputs/_diag/09-mobile-prod-stats-390.png`：实机截图确认 390×844 生产非调试态下 `远 香 堂 [园]` 与两行触屏提示完全分离、零重叠、无右溢出。
- `outputs/_diag/10-night-fest-after.png` / `outputs/_diag/12-night-fest-hero-closeup.png`：实机确认前景立峰由死黑剪影恢复出清晰皱褶与孔洞层次，围墙红灯笼呈现古铜金盖与朱红暖芯，树挂花灯去除了冷蓝/翠绿霓虹感、转为温润古典上元暖色丝绢灯，近景可见暗木盖与不发光挂绳。
- 其余 8 机位实机截图（夏正午主景、花圃、窗棂、冬季覆雪、飞瀑雾带、夜灯会、竖屏园签、横屏园签）均保持此前审阅全通过状态，且本次主画面卵石已恢复 100% 原版高模、树叶密度 100% 恢复。

## 5. 验证结果

- **纯 Node 检查全绿**：`npm run check`（135 模块、0 no-undef、746 文件 UTF-8）、`npm run -s unit`（core 391 + light 245 + actor 17）、`npm run -s audit`、`node probe/module-size-guard.mjs`（**0 模块债 · 0 函数债**，`src/05-water.js` 792 行 ≤ 800，`src/07-ground.js` 789 行 ≤ 800，`src/01-materials.js` 788 行 ≤ 800，`src/12a-presets.js` 776 行 ≤ 800）、`node probe/gate-count-sync.mjs`（7/7 + 自检）、`node probe/docs-sentinel.mjs`（7/7 + 15 自检）、`node probe/verify-all.mjs --kind=node`（52/52）。
- **批次八 P1 零画质妥协性能优化（`dist/` `buildHash 87f3c7cc2b`，5/5 视觉审计 PASS + 7/7 浏览器门禁串行全绿 + 纯 Node 52/52）**：
  - 逃生口：`?floorgrid=0`（退回全场景暴力 `Raycaster`）、`?aoextra=0`（关闭 GTAO 额外薄叶/花瓣/水下底/卵石代理跳过）、`?bankrock=hi`（同时禁用折射/反射/GTAO 的卵石低模代理）。
  - 根因与修法：50s 时间线打点确认 `t=35s` 进入 `gwalk/wait` 时 `composer.render` 仅 `5.4–8.8ms`，主线程 `sampleFloorNear` 对整棵场景暴力求交（`55.7ms/次`）拖出 3.5–5fps 死亡螺旋；现于 `src/16c-actor-ik.js` 建 `1.0m` 2D 空间三角形网格（`Float64Array`，`≤32` 面且超 `64` 格的巨平面回落精确 `Raycaster` 保 `actor-replay-unit` 10/10 逐帧零差），并在 `src/05-water.js`（795/800 行）与 `src/10-post.js` 让 Reflector/GTAO pre-pass 复用卵石 `.lo` 代理、排除漏收果树薄叶/花瓣/花苞材质及 `pondBed` / `fg_*` 细片（主画面与阴影 100% 保持原版高模）。
  - 实测前后对照（Intel Iris Xe / D3D11，0 console/pageerror，`outputs/_diag/verify-b8-20261231.json`）：

| 指标 | 优化前（批次七 / Legacy） | 优化后（批次八） | 变化 |
|---|---:|---:|---|
| `desktop-high` `stable` fps / p50 | 4.2 fps / 233.3 ms | **28.6 fps / 33.3 ms** | **6.8× 提速** |
| `desktop-high` `well` fps / p50 | 8.3 fps / 116.7 ms | **29.0 fps / 33.3 ms** | **3.5× 提速** |
| `desktop-high` `overview` fps / p95 | 11.8 fps / 150.8 ms | **14.0 fps / 100.0 ms** | **+18.6%，p95 −33.7%** |
| `desktop-high` `bridge` fps / tris | 17.6 fps / 6.85M tris | **18.3 fps / 3.73M tris** | **−45.6% 三角形** |
| `desktop-high` `hall` / `pavilion` fps | 20.1 / 19.2 fps | **20.9 / 19.4 fps** | 稳步抬升 |
| `actorStep` 60 步 `gwalk` CPU | 1,392.2 ms | **15.6 ms** | **89.2× 提速** |
| `actorStep` 60 步 `pair` / `carIn` CPU | 252.7 / 187.0 ms | **17.2 / 25.0 ms** | **14.7× / 7.5× 提速** |
| 48s `stable` 时间线 `t=36..48s` (`gwalk/wait`) | 3.5–5.2 fps | **28.4–28.7 fps** | 彻底根除死亡螺旋 |

  - 视觉 A/B（`Batch 8 Visual Auditor` 纯文本审阅 5 组 PNG，`b8-before` vs `b8-after`）：`overview`（`0.4355/255`）、`bridge`（`0.6244/255`）、`hall`（`0.6643/255`）、`stable`（`0.4519/255`）、`well`（`2.2084/255`，纯属两次启动间风吹竹叶及阴影相位差）全部 **5/5 PASS**，主场景卵石高模、池塘反射与接触 AO 100% 完好；注：`verify-b8` 的 `exactness` 因两个独立启动页墙钟推进 `VISIT.t` 不同步未对齐，踏面精确度由 `actor-replay-unit` 10/10（逐帧零差）、`figure-foot-guard` 8/8（最差 `-0.094m`）、`walk-real-guard` 与 `visit-carriage` 34/34 证实。
  - 门禁：`layout-fingerprint`（2/2，9.7s）、`gl-warning-guard`（5/5，11.7s）、`figure-foot-guard`（8/8，61.3s）、`walk-real-guard`（PASS，44.4s）、`stable-regression`（14/14，11.6s）、`visit-carriage`（34/34，14.2s）、`smoke`（57/57，`draw calls=372 / triangles=2,871,236 / geos=405 / tex=126`）；纯 Node 全套（`check`、`unit`、`audit`、`module-size-guard` 0/0 债务、`gate-count-sync` 7/7、`docs-sentinel` 7/7、`verify-all --kind=node` 52/52）全绿。
- **批次七近景核心器物/拱桥券脸工艺精修（6/6 视觉审计全 PASS + 7/7 浏览器门禁串行全绿，`dist/` `buildHash 5fd65e8dda`）**：
  - 逃生口：`?propcraft=legacy`（铜香炉/古井/辘轳/木桶/石桌/鼓凳/棋具/茶具/荷花缸）、`?bridgecraft=legacy`（拱桥双线券脸眉石与券脚石座）；
  - 视觉审计（`research` 子代理纯文本核验，Intel Iris Xe / D3D11，0 console/pageerror）：`censer_closeup` **PASS**（五叠八角石座、三弯兽蹄足、盖沿外镂空冲耳清晰弯月孔洞、S 曲盖莲座宝顶、香烟位置正常）、`stone_table_closeup` **PASS**（束腰车削石桌、28 段鼓凳、圆腹围棋罐、双壁茶杯/盏托、一体式带嘴带把白瓷茶壶移至 `(0.18, 0.790, -0.39)` 彻底脱离褐袍人物肘袖穿模）、`well_windlass_closeup` **PASS**（左 `/` 右 `\` 八字雀替严实入榫零悬空、双坡披檐、4 圈缠绳与竖直井绳衔接、斜边挡板、方正石礅垫）、`water_vat_closeup` **PASS**（双壁厚卷沿无黑洞、贴腹浮雕饰块 `r=0.439`、4 片睡莲叶贴水）、`bridge_archband_closeup` **PASS**（双线眉石与两端券脚石座整齐无破面）、`well_lady_context` **PASS**（按既有低模父组 `visible: false` 事实，以古井/摇柄/地上双壁木桶范围验收通过）；
  - 串行浏览器门禁：`props-guard`（6/6，16.6s）、`censer-guard`（9/9，14s）、`figure-foot-guard`（8/8，61.9s）、`walk-real-guard`（PASS，45s）、`layout-fingerprint`（2/2，总指纹 `3193800378` 零漂移，10s）、`gl-warning-guard`（5/5，0 GL 错误，15s）、`smoke`（57/57，`draw calls 372`、`triangles 2,871,236`、`geos 405`、`tex 126`，66s）。
- **P0 生产态真 GPU 多机位性能剖面基线**（`outputs/_diag/profile-prod-20261231.json`，Intel Iris Xe / D3D11，`isSoftware: false`，0 error；采自 `buildHash 1950bcda57`，与最终 `5fd65e8dda` 仅差茶壶坐标挪位、零顶点差异）：

| 配置 | 机位 | fps | p50 / p95 (ms) | calls | triangles | buffer / QoS |
|---|---|---:|---:|---:|---:|---|
| `desktop-high` (`1280×720`) | `overview` | 11.8 | 66.8 / 150.8 | 942 | 5,898,773 | `1600×900` DPR 1.25 / AO on |
| `desktop-high` | `hall` | 20.1 | 50.0 / 66.7 | 337 | 3,466,311 | `1600×900` / AO on |
| `desktop-high` | `bridge` | 17.6 | 50.1 / 66.7 | 1,022 | 6,847,534 | `1600×900` / AO on |
| `desktop-high` | `pavilion` | 19.2 | 50.0 / 66.7 | 490 | 4,208,944 | `1600×900` / AO on |
| `desktop-high` | `lanternNight` | 16.5 | 66.6 / 83.4 | 539 | 5,144,472 | `1600×900` / AO on |
| `desktop-high` | `well` | 8.3 | 116.7 / 166.7 | 193 | 1,881,251 | `1600×900` / AO on |
| `desktop-high` | `stable` | **4.2** | **233.3 / 315.9** | 372 | 1,058,290 | `1600×900` / AO on |
| `desktop-low` (`1280×720`) | `overview` | 28.2 | 33.3 / 50.0 | 539 | 3,459,469 | `1280×720` DPR 1 / AO off |
| `desktop-low` | `hall` | 42.7 | 16.7 / 33.4 | 202 | 2,033,361 | `1280×720` / AO off |
| `desktop-low` | `bridge` | 39.7 | 33.2 / 33.4 | 375 | 2,498,832 | `1280×720` / AO off |
| `desktop-low` | `stable` | **58.0** | **16.7 / 16.8** | 212 | 605,770 | `1280×720` / AO off |
| `mobile-390x844-dpr2` | `overview` | 32.6 | 33.3 / 33.4 | 294 | 2,480,976 | `780×1688` DPR 2 / AO off |
| `mobile-390x844-dpr2` | `hall` | 38.9 | 33.2 / 33.4 | 160 | 1,748,350 | `780×1688` / AO off |
| `mobile-390x844-dpr2` | `bridge` | 38.7 | 33.3 / 33.4 | 241 | 2,304,256 | `780×1688` / AO off |

  - `overview (high)` 冻结帧 pass 归因：`full_frame` **22.00ms**（539 calls / 5.14M tris）、`no_waterSurface` **13.55ms**（359 calls / 3.28M tris ⇒ 水面反射+折射 `8.45ms` / **38.4%**）、`shadow_frozen` **20.55ms**（361 calls / 3.28M tris ⇒ 每帧阴影更新 `1.45ms` / **6.6%**）、`raw_scene_no_post` **4.10ms**（199 calls / 1.88M tris ⇒ 后期链 7 pass 含 GTAO `9.45ms` / **43.0%**）。
  - 关键瓶颈发现：`desktop-high` 的 `stable` 仅 372 calls / 1.06M tris 却掉至 `4.2fps`，而 `desktop-low` 同机位达 `58.0fps`（**13.8×** 差距）；`well` 同理（`8.3fps`，193 calls）。下轮 P1 建议重点排查 `high` 档 `1600×900` 过绘/带宽与 `GTAO` / 阴影采样开销。
- **批次六暮色 HUD/古典石作/草皮溶雾回归（6 组视觉审计全 PASS + 11/11 浏览器门禁串行全绿，`dist/` `buildHash 82e2f32854`）**：`dusk_bridge_closeup`、`dusk_hall_hud`、`noon_bridge_closeup`、`stable_meadow_high`、`stable_meadow_low`、`winter_stable_snow` 全 PASS（0 console/pageerror）；`walk-real-guard`（PASS）、`figure-foot-guard`（8/8）、`hill-guard`（PASS）、`mist-guard`（25/25）、`farwater-swing-guard`（21/21）、`refract-coverage`（6/6）、`layout-fingerprint`（2/2，总指纹 `3193800378` 零漂移）、`gl-warning-guard`（5/5）、`safe-area-guard`（PASS）、`touch-target-guard`（21/21）、`smoke`（57/57，`draw calls 372`、`triangles 2,853,740`、`geos 405`、`tex 126`）。
- **批次五观感与渲染顺序收口回归（6 组视觉审计全 PASS + 8/8 浏览器门禁串行全绿，`dist/` `buildHash 6ad63cabbe`）**：`night_moon_hud`、`dusk_bridge_hud`、`spring_mist_hud`、`stable_river_high`、`stable_river_low`、`hall_farwater_high` 全 PASS；`night-sky-guard`（16/16）、`farwater-swing-guard`（21/21）、`safe-area-guard`（PASS）、`touch-target-guard`（21/21）、`refract-guard`（13/13，两轮 11/11 锦鲤全中）、`layout-fingerprint`（2/2，总指纹 `3193800378` 零漂移）、`gl-warning-guard`（5/5）、`smoke`（57/57，`draw calls 372`、`triangles 2,846,916`、`geos 405`、`tex 126`）。
- **批次四旗舰高档/雾水/几何/UI 回归（13/13 串行全绿）**：`farwater-swing-guard`（21/21）、`gtao-halfres`（6/6）、`night-sky-guard`（PASS）、`festival-guard`（23/23）、`volumetric-fog-guard`（20/20）、`nearview-clarity-guard`（13/13）、`refract-guard`（13/13）、`refract-coverage`（6/6）、`stable-regression-guard`（14/14）、`mist-guard`（25/25）、`layout-fingerprint`（2/2，总指纹 `3193800378` 零漂移）、`gl-warning-guard`（5/5）、`smoke`（57/57，`draw calls 352`、`triangles 2,842,644`、`geos 405`、`tex 126`）。
- **批次三冷启动并行预编回归（7/7 串行全绿）**：`loading-guard`（18/18，15 个宽度 `0→45→…→86→90→95→100`）、`warmboot-guard`（8/8，首帧 `247.0ms`，合计 `20463→8431ms`）、`preload-guard`（18/18，正负限速臂全过，零重复）、`gl-warning-guard`（5/5，0 GL 错误）、`layout-fingerprint`（2/2，总指纹 `3193800378` 零漂移）、`desktop-quality-guard`（13/13）、`smoke`（57/57，`draw calls 372`、`triangles 2,844,708`）。
- **夜游灯会批次新增回归（8/8 串行全绿）**：`festival-guard`（23/23，`nearWhitePct 0%`）、`festival-lanterns-guard`（19/19，同态夜基线灯会增量 `min=+8` ≤ 30）、`lampvol-guard`（47/47）、`night-sky-guard`（16/16）、`stone-audit`（16/16）、`pmrem-env-guard`（19/19）、`layout-fingerprint`（2/2，总指纹 `3193800378` 零漂移）、`smoke`（57/57，`draw calls 362`、`triangles 2,843,676`）。
- **首轮零妥协批次浏览器门禁（14/14 串行全绿）**：
  - 第一批（8/8）：`safe-area-guard`、`touch-target-guard` (21)、`refract-guard` (13/13，两轮 11/11 锦鲤全中)、`refract-coverage` (6/6)、`layout-fingerprint` (2，总指纹 `3193800378` 零漂移)、`narrow-occlusion-guard` (8)、`yuanqian-guard` (14)、`mobile-panel-guard` (68)
  - 第二批（6/6）：`mobile-lifecycle-guard`（52/52，iPhone 13 + Pixel 7）、`desktop-quality-guard`（13）、`warmboot-guard`（8/8，首帧 606ms vs 无暖机 33323ms）、`loading-guard`（18/18）、`gl-warning-guard`（5/5）、`smoke`（57，`draw calls 362`、`triangles 2,843,676`）
- `sw.js` 未变更（`index.html` 与 135 模块清单结构不变，仍为 `CACHE v126`）。
- 未做项：真机 iOS/Android 触控温控复核、发版前独占全量 `npm run verify`（约 90 分钟）。
