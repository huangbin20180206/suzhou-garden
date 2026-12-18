<!-- status: active · last-verified: 2026-12-18 · owner: Hark -->

# 现状 · STATUS（唯一活的一页）

> 这是「现在在哪」的唯一入口。历史交接与过期报告在 [`docs/archive/`](archive/)（只读）。
> 数字以命令输出为准；这里的门数口径由 `probe/docs-sentinel.mjs` 每次核对着真值源。

## 一句话

版本 **1.3.0**（`package.json`）。分支 `chore/governance-20261217`（基于 `fix/polish24b` `f4aa198`）：
工程治理三阶段开工 —— 第 1 周止血（`8662920`：常驻契约 [AGENTS.md](../AGENTS.md)、文档哨兵、docs 归档、CI 去「假绿」）；第 2–4 周减脂（`07dde91`：README 180 行 + 五卷分卷、CHANGELOG 801→231 行 + 两卷归档、债务看板 [DEBT.md](DEBT.md)）；第 5–8 周硬化首批，已提交为小步：
`51b1e97` 批一 `16c-actor-ik`、`fe7ccbd` 批二 `16d-actor-finish`、`1a4ada9` 批三 `16e-actor-defs` + `sw.js` 78 模块 / `CACHE v76`（三批纯搬家，`16-actors.js` 6080 → 4649 行），接一笔体量守卫 `module-size-guard` + 数字真值同步（acorn 显式依赖、DEBT 看板、本页）；2026-12-18 批四 `06j-mist`（从 `06j-herbs.js` 原样搬出雾絮场 187 行，`06j-herbs.js` 844 → 659 行、退出模块债台账，`sw.js` 79 模块 / `CACHE v77`）；批五 `03a-windows`（从 `03-factory.js` 原样搬出窗棂与小木作 331 行，`03-factory.js` 856 → 528 行、退出模块债台账，`sw.js` 80 模块 / `CACHE v78`）；批六 `01c-textures-flora`（从 `01b-textures.js` 尾部原样搬出花木/器物/宫灯贴图 357 行，`01b-textures.js` 881 → 529 行、退出模块债台账，`sw.js` 81 模块 / `CACHE v79`）；批七 `04a-hall-furnishing`（从 `04-buildings.js` 原样搬出厅堂陈设 114 行，`04-buildings.js` 858 → 747 行、退出模块债台账，`sw.js` 82 模块 / `CACHE v80`）；批八 `06h-hero-stone`（从 `06h-rock.js` 原样搬出特置立峰整簇 565 行，`06h-rock.js` 923 → 361 行、退出模块债台账，`sw.js` 83 模块 / `CACHE v81`）；批九 `11c-feedback`（从 `11c-ux.js` 原样搬出轻提示/反馈出口整簇 146 行，`11c-ux.js` 807 → 664 行、退出模块债台账，`sw.js` 84 模块 / `CACHE v82`）；批十 `15h-horse-skin`（从 `15b-horse-rig.js` 原样搬出补件/上花纹/伪蒙皮整簇 472 行，`15b-horse-rig.js` 1006 → 537 行、退出模块债台账，`sw.js` 85 模块 / `CACHE v83`）；批十一 `15i-stable-road`（从 `15e-stable.js` 原样搬出院外两条花街路 + 石灯笼桩位表/预建灯整簇 745 行，`15e-stable.js` 1305 → 560 行、退出模块债台账，`sw.js` 86 模块 / `CACHE v84`）；批十二 `12k-gates`（从 `12a-presets.js` 尾部原样搬出叠加特效门控 / 自然节拍 / 余韵状态机整簇 456 行 + 纯数学小件 7 行，`12a-presets.js` 1430 → 972 行、仍超软限故冻结值只降为 972，`sw.js` 87 模块 / `CACHE v85`）；批十三 `08g-walk-cam`（从 `08d-tour.js` 前段原样搬出步行环线 / 机位飞行 / 开场运镜 / 机位表整簇 555 行，`08d-tour.js` 1160 → 608 行、落入软限内 ⇒ 台账销账；`sw.js` 88 模块 / `CACHE v86`）；批十四 `12l-time-season`（从 `12a-presets.js` 原样搬出时段预设 `ENV_TIME` 与季节预设 `ENV_SEASON` 两张纯数据表 217 行 + 只被 `ENV_TIME` 引用一次的 `DUSK_WARM` 一行，`12a-presets.js` 972 → 758 行、落入软限内 ⇒ 台账销账，`sw.js` 89 模块 / `CACHE v87`）；批十五 `01a-surface`（从 `01-materials.js` 原样搬出水面反射 shader / 辅助 pass 状态 / 高度雾 uniform 登记 / 季节色调登记 / 远山材质整簇 404 行，`01-materials.js` 1183 → 784 行、落入软限内 ⇒ 台账销账，`sw.js` 90 模块 / `CACHE v88`）；批十六 `14a-props-craft`（从 `14-props.js` 原样搬出 ⑤ 香炉 ～ ⑩ 花街铺地整簇几何工厂 549 行，连同私有抖动流 `PR`/`jr`/`TAU3` 5 行一起搬走（`jr` 与 `TAU3` 补 export 经门面回来，仍是同一份闭包），`14-props.js` 1299 → 752 行、落入软限内 ⇒ 台账销账，`sw.js` 91 模块 / `CACHE v89`；同批修 `probe/_codeonly.mjs` 的 `topLevelDecls`：一行多声明导出 `export const A = 1, B = 2;` 旧实现只收第一个名字 ⇒ `BUCKET_H` 被 import-audit 误判，现按顶层逗号收齐（`codeonly-unit` +5 断言））；批十七 `08h-aquatic-fauna`（从 `08c-aquatic.js` 原样搬出停栖蜻蜓群 + 荷花费/泳龟/水禽预抽纯声明簇 328 行，`08c-aquatic.js` 1084 → 764 行、落入软限内 ⇒ 台账销账，`sw.js` 92 模块 / `CACHE v90`；`LR`/`lrr` 是带状态的荷花随机流，原名留在新模块、只以别名 `LOTUS_RNG`/`AQUATIC_LRR` 转出、门面 `as` 回原名，仍是同一份流）；批十八 `08i-hero-stale`（从 `08-assemble.js` 原样搬出特置立峰·云根整簇 370 行 —— `HERO_POS` 预计算 + 石矶 + 主峰 + 两伴石 + 石根草叶 + 「云根」题名石刻 + 近观机位回填，`heroStones` 353 行函数体逐字节未改、只把 `deferBootFirst('立峰·云根', function heroStones(){…});` 拆成「具名函数声明住新模块 + `08-assemble` 原位一行 `deferBootFirst('立峰·云根', heroStones);`」以保住 `unshift` 插队次序 立峰 → 花圃 → 马厩 → 柳/竹…；`08-assemble.js` 1019 → 658 行、落入软限内 ⇒ 台账销账，`sw.js` 93 模块 / `CACHE v91`；函数键 `heroStones` 353 行改归属 `08i-hero-stale.js`、冻结值不变）；批十九 `15j-garden-flora`（从 `15f-flower-garden.js` 的 1148 行里原样搬出原 L36–679 共 644 行「花圃底稿簇」—— `FG`/`DRIFTS` 地表常量、`SPECIES` 与四条顶层赋值、`MUM_BY_DRIFT`/`GARDEN2_ON`/`TER`、几何小工 `headGeo`/`bladeClump`/`shrubMound`/`twigGeo`/`stoneGeo`/`growMat`/`growDepthMat`/`stalkGeo`/`bladeClumpTop`、`plantSpecies`、贴图 `canvasTex`/`iceCrackTex`/`huajieTex`、`pathRibbon`/`plazaPatch`/`terraceTop`，连同私有抖动流 `mulberry32(41)` 与 `new THREE.Matrix4()` 等模块级临时量一起随簇走；`15f-flower-garden.js` 1148 → 511 行、落入软限内 ⇒ 台账销账，`sw.js` 94 模块 / `CACHE v92`；`gy`/`stoneGeo`/`_m4` 三个通用短名在新模块以别名 `gardenY`/`gardenStoneGeo`/`gardenM4` 转出、门面 `as` 回原名 ⇒ 同一绑定，`08-assemble`/`11-loop` 零改动；`huajieTex` 152 行与 `(anon#7)` 150 行函数键改归属 `15j-garden-flora.js`、冻结值不变；`audit-fix-unit` 只把读取路径改到新模块、断言未动）；批二十 `12m-meteors`（从 `12b-sky.js` 的 1125 行里原样搬出流星雨整段原 L811–1125 共 315 行 —— `METEORS`、私有随机流 `mulberry32(20261010)`、`MT_*` 常量与粒子状态数组、`mtPickColor`/`mtRadiantDir`/`mtSpawn`、模块期建网格的裸块、`_mtOn` 门控、`setMeteorsForce`/`meteorState`/`tickMeteors` —— 并把闪电与流星共用的反投影工具 `skyAt`（原 L67–84，`_lnNd` + 注释 + 函数；声明行前只加 `export ` 关键字）一并交给新模块持有，`12b-sky` 余部 `import { skyAt, … }` 回去继续给闪电用；`12b-sky.js` 1125 → 793 行、落入软限内 ⇒ 台账销账，`sw.js` 95 模块 / `CACHE v93`；跨文件环的插槽不变 —— `12-env` 照旧只调 `bindSkyEnv(ENV, reapply)`，它同行把 `state` 转给新模块 `bindMeteorEnv(state)`；`tickFireworks` 122 行仍在 `12b-sky` 未动，`11-loop`/`12-env` 的 import 零改动）；批二十一 `06o-peach-tree`（从 `06l-orchard.js` 的 1026 行里原样搬出四段共 791 行 —— 桃树骨架 `makePeachTree` 整函数（原 L30–802，773 行：私有流 `mulberry32((round(x*1000)*73856093) ^ (round(z*1000)*19349663))`、根颈/斜根、主枝/三级枝、枯枝挂灯实例、冠层叶幕壳、桃叶、桃花三态花/苞/凋、桃果与落瓣、红梅青梅分支）、挂灯/花苞/凋花三份可变数组与 `TREE_LANTERN_MAT`/`MATB`（原 L12–22）、`baseY` 注释（原 L24–29）、`FRUIT_STAGE_ON` 开关（原 L814）；新文件 `src/06o-peach-tree.js` 800 行整 = 头注释 2 + 只含切片所需 import 6 + 原文 791 + 空行 1，只依赖 vendor/00-config/06k-willow/01-materials/03-factory/06c-organs；状态跟着桃树走 ⇒ 新模块不 import `06l`，`06l-orchard.js` 1026 → 237 行、落入软限内并销账，余部 `import { makePeachTree, treeLanternInsts, budMeshes, witheredMeshes, TREE_LANTERN_MAT, MATB, FRUIT_STAGE_ON } from './06o-peach-tree.js';` 后 `export { … };` 同一绑定，`FRUIT_STAGE`/`stageInject`/`installFruitStages()`/`applyFruitStages` 与梅/桂/兰三函数一行未改；`makePeachTree` 773 行函数键改归属 `06o-peach-tree.js`、冻结值不变；`06i-trees` 门面对 `06l` 的 import 零改动 ⇒ `08-assemble`/`12f-season` 零改动；`sw.js` 96 模块 / `CACHE v94`）；批二十二 `15k-horse-behavior`（从 `15c-horse-life.js` 的 1112 行里原样搬出原 L23–391 共 369 行 —— `HORSE_LIFE` 状态机与 `_sr = mulberry32(20261011)` 私有流、白雾临时对象 `_lifePP`/`_lifeDrift`、`horseLifeDebug`/`horseLifeState`/`tinkerPoseDebug` 诊断、`horseBreathMesh = makeBreathMesh('horseBreath', 48, 0.45)`、`HORSE_GAIT` 步态表、`_horseBlobMat`/`attachHorseBlob` 贴地软影、`GAIT_OFFSET`/`GAIT_KEYS`/`gaitPose(mode, phase, out)` 步态相位、`holdHorse`/`updateHorseGait(h, dt)`、`_leg4`/`anyBreathAlive`、`tickStableLife(dt)` 153 行整函数（吃草/受喂/步态/甩尾/抬蹄/冬季白气 `BREATH.vis` 与 `breathFade(u)`）；新文件 `src/15k-horse-behavior.js` 378 行 = 头注释 3 + 只含切片所需 import 5 + 空行 1 + 原文 369，只依赖 00-config / 15b-horse-rig / 15a-shared / 06n-breath / vendor、不 import `15c`，切片对余部零引用；`_tinkerWarned` 仍被余部 `loadStableHorses` 的 Tinker 分支读写 ⇒ 留在 15c（原 L20–22 四行随注释不动）；`15c-horse-life.js` 1112 → 744 行、落入软限内并销账，余部 = 新头注释 6 + import/转出 13（`import { HORSE_LIFE, _sr, horseLifeDebug, horseLifeState, tinkerPoseDebug, horseBreathMesh, HORSE_GAIT, _horseBlobMat, attachHorseBlob, GAIT_OFFSET, gaitPose, holdHorse, updateHorseGait, tickStableLife } from './15k-horse-behavior.js';` 后 `export { … };` 同一绑定）+ 原 L19–22（4 行）+ 原 L392–1112（721 行逐字节未改：下载必须在求值期发起、`_horseSrc`/`horseSrcOnce`、`HORSE_MODEL = 'rodin'`、Rodin 换装 `settleRodin`/`bakeRodinGeometry`/`rodinSrcOnce`/`_RODIN_BOOT`/`rodinRigData`/`_rodinRigCache`/`rodinRigOf`、`_horseLoadStarted`/`rodinSlotModel`/`loadRodinHorses`、`loadStableHorses`、`_horseCoat`/`horseCoatMaps`、`makeHorse`），只被切片用的 `advanceStableTime`/`applyTinkerPose`/`applyRodinPose`/`_stT`/`_tv`/`makeSoftAlphaTex`/`BREATH`/`makeBreathMesh`/`breathDrift`/`breathFade`/`writePuff`/`flushPuffs` 从 15c 的 import 里收敛掉；`15-stable.js`、`15d-carriage.js`、`15e-stable.js` 三处 import 零改动；函数键 `tickStableLife`（153 行）改归属 `15k-horse-behavior.js`、冻结值不变，`15c` 余部因前面少了 3 个短匿名函数，原 `(anon#21)`/`(anon#22)`（236/233 行，`loadStableHorses` 内回调）序号前移为 `(anon#18)`/`(anon#19)`、函数体与冻结值不变；探针只改读源：`audit-fix-unit.mjs` 读 `../src/15k-horse-behavior.js`（`BREATH.vis` / `breathFade(u)` 断言与正则不变）；`sw.js` 97 模块 / `CACHE v95`）；批二十三 `08j-figure-acts`（从 `08b-figures.js` 原 2005 行里原样搬出原 L15 的 `_SIDES` 与原 L1788–2005 的人物动作状态机整段共 219 行 —— 块注释「人物动作状态机（2026-10-21 · 人物 P0）」与三条纪律、`figSmooth` / `figHash` / `figWin` / `figActInit`、`tickFigureAction(f, dt)` 153 行整函数（按 `poseName` 定死动作种类：先生作揖 salute / 品茗举盏 sip / 对弈思考 board / 抚琴 qin / 书童小跳 hop / 仕女汲水 draw，左右臂遍历 `_SIDES`，相位由 `figHash` 站位散列派生、不吃 `jr`/`WR`，起落用 `figSmooth` 包络）；新文件 `src/08j-figure-acts.js` 225 行 = 头注释 3 + `import { TAU } from './00-config.js';` 1 + 空行 1 + 原 L15（`const _SIDES = [-1, 1];`，只被本切片用且仅出现一次）1 + 空行 1 + 原文 218，只依赖 `00-config` 的 `TAU`、不 import `08b`，只导出 `tickFigureAction`；切片对余部零引用（eslint-scope `inside used outside: none`）；`08b-figures.js` 2005 → 1788 行（−217），仍 >1500 属硬限台账、冻结值只降未销账，余部 = 新头注释 5 + 原 import 10（余部仍用 `THREE` / `TAU` 等）+ `import { tickFigureAction } from './08j-figure-acts.js';` 后 `export { tickFigureAction };` 同一绑定（原先的 `export function` 改为先 import 再 export 列表）+ 空行 + 原 L17–1786（1770 行逐字节未改）；`11-loop.js:55` 的 import 零改动，`audit-fix-unit.mjs` 读的 `hemWeight` / `addHemFlutter` / `silk` 段都在余部 ⇒ 零改动；函数键 `tickFigureAction`（153 行）改归属 `08j-figure-acts.js`、冻结值不变，切片内其余函数（`figSmooth` 6 / `figHash` 6 / `figWin` 3 / `figActInit` 25）均 <120 不新入函数债，且它们在原模块匿名编号末尾之后，余部 `(anon#16)`–`(anon#19)` 序号不变；`sw.js` 98 模块 / `CACHE v96`）；批二十四 把 `08b-figures.js` 的材质/贴图/躯干小工簇（原 L102–L408 共 307 行：`figMat` / `SILK_ON` / `silkSheenColor` / `figSilk`（`?silk=0`）/ `ROBE_WIND_ON` / `ROBE_HEM` / `hemWeight` / `addHemFlutter`（袍摆随风吃 WIND，不消耗 `jr()`）/ `FIG_SKIN` / `figSkinMat` / `figTexCache` / `figFaceTexture` 137 行脸贴图 / `figFaceMatA` / `figFaceMatC` / `figClothTexture` / `FIG_EW`+`FIG_ED` / `profR`）原样搬去 `src/08k-figure-dress.js`（314 行 = 头注释 4 + `THREE`/`WIND` 两条 import + 空行 1 + 原文 307，逐行原文未改、仅 9 行声明加 `export ` 前缀，原文自带 export 3 处不动；只依赖 vendor 与 `01-materials.js` 的 `WIND`、不 import `08b`，导出 13 名）；`08b-figures.js` 1788→1483 行（−305）首次降到 ≤1500、退出硬限台账（硬限剩 3 个），但仍 >800 属软限台账、冻结值只降未销账；08b 删去 `WIND` import（代码行不再用 WIND），以一行 `import { figMat, figSilk, addHemFlutter, figSkinMat, figFaceMatA, figFaceMatC, figClothTexture, FIG_EW, FIG_ED, profR } from './08k-figure-dress.js';` 接回同一绑定（调用点/`08j`/探针零改动），切片私有名 `SILK_ON`/`ROBE_WIND_ON`/`FIG_SKIN`/`figTexCache`/`figFaceTexture`/`document` 对余部零引用；函数键 `figFaceTexture`（137 行）改归属 `08k-figure-dress.js`、冻结值不变；`sw.js` 99 模块 / `CACHE v97`）；批二十五 把 `08b-figures.js` 的看烟花一家 watcher 簇（原 L1298–L1483 共 186 行：`FW_AIM` / `watchYaw` / `WATCHERS` / `wrapWatcher` / `buildWatchers` 48 行 / `updateWatchers` 78 行）逐行原文搬去 `src/08l-figure-watchers.js`（197 行 = 头注释 4 + 6 条 import + 空行 1 + 原文 186，原文两个 `export function` 原样保留；只吃 `THREE`/`world`/`TAU`/`ENV`/`setGoPiecesVisible` 与 `08b` 的 `WR`/`makeScholar`/`makeChildScholar`/`driveWalkers`，单向 import `08b` 不成环）；`08b-figures.js` 1483→1297 行（−186，只降，仍 >800 属软限台账），删 `ENV` import 与 `setGoPiecesVisible`（只被 `updateWatchers` 用），为 `makeScholar`/`driveWalkers`/`makeChildScholar` 三行声明加 `export `（函数体逐字节未改），余部 L2–L1296 原文一致；`08-assemble.js` 的 import 改指 `./08l-figure-watchers.js`（调用点 `buildWatchers();` 与 `export { updateWatchers };` 不动，11-loop 零改动）；`sw.js` 100 模块 / `CACHE v98`）；批二十六 把 `08b-figures.js` 的共享状态与站姿人物工厂（原 L22–L104 共 83 行：`jr` / `WR` 两条布局流 + 造型/服色注释 + `FIG_HAIR` + `FIG_PALETTE`；原 L117–L539 共 423 行：`figures` 数组 + `makeScholar` 422 行）逐行原文搬去 `src/08m-figure-makers.js`（516 行 = 头注释 4 + import 5 + 空行 1 + 原文 506，原文 6 处 `export` 原样；只吃 `THREE`/`mesh`/`groundHeight`/`TAU`/`mulberry32` 与 `08k` 的 10 名绑定，不 import `08b` ⇒ 不成环）；`08b-figures.js` 1297→**795 行**（−502，≤800 **从软限台账销账**）：一行 import + 一行 `export { jr, WR, figures, FIG_HAIR, FIG_PALETTE, makeScholar };` 原样转出同一绑定（`08-assemble`/`08l`/`16d`/`main` 零改动，`buildFigures()` 原位不动、`jr()` 次数与次序不变），`00-config` import 去掉不再用的 `mulberry32`；减法键 `'08b-figures.js': 1297`，函数键 `makeScholar` 改归属 `08m-figure-makers.js`（冻结值 422 不变）；`sw.js` 101 模块 / `CACHE v99`）。全部提交只在本地分支，**未 push / 未打 tag**。

## 基线（2026-12-17 起实测；2026-12-18 批二十六后已复核）

| 命令 | 结果 |
|---|---|
| `npm run check` | PASS（101 个模块语法/入口） |
| `npm test`（`probe/smoke.mjs`，无头加载真页面） | ALL PASS（57 项，约 2 分钟） |
| `npm run -s unit:core` | 390 pass |
| `npm run -s unit:light` | 245 pass（新增/改后的 gate-tags-unit 等计入；ux-pure-unit 期望串已同步 148） |
| `npm run -s audit` | 全部 PASS |
| `node probe/gate-tags-unit.mjs` | pass（含隔离清单 / CI 不再吞红 / 隔离项呈现） |
| `node probe/gate-count-sync.mjs` | ALL PASS |
| `node probe/docs-sentinel.mjs` | ALL PASS（文档契约 + 变异自检） |
| `node probe/verify-all.mjs --kind=node` | 纯 node 门（52 道）全部 ALL PASS（含新增 docs-sentinel、module-size-guard） |
| `node probe/module-size-guard.mjs` | ALL PASS：硬限超限 3 个（最大 `16-actors.js`）· 模块债 3（全为硬限；`08b-figures.js` 795 行已销账）· 函数债 63；8 项变异自检真能红 |
| `npx eslint .` / `node probe/import-audit.mjs` | 0 错 / PASS（101 模块） |

**门数真值**（真值源：`probe/verify-all.mjs` 的 `SUITES` / `QUICK`、`probe/_gate-tags.mjs`、磁盘 `probe/*.mjs` / `src/*.js`）：

- 全量 **148 道门**：纯 node 52 道 / 浏览器 logic 58 道 / 浏览器 pixel 38 道。
- 快门 `verify:quick` = **53 道**（新增 docs-sentinel 与 module-size-guard，均纯 node）。
- 探针 228 个 .mjs；场景代码 101 个模块。
- 片尾工作量快照 `src/00c-ux.js` 的 `DEMO_STATS.gates` 已同步为 148；`srcLines` 已对齐实测（C8 允许 ±3%，快照值取建账日实测；批二十六后 51237）。

## CI 现状（2026-12-17 起不再「假绿」）

`.github/workflows/ci.yml`：

| job | 何时跑 | 是否阻塞 | 说明 |
|---|---|---|---|
| `node-gates`（纯 node 门 + 生产构建） | push / PR / 手动 / 夜间 | **阻塞合并** | 唯一可信托管：eslint + unit 三组 + `verify-all --kind=node` + 台账/清单 + `build:prod`，约 3~5 分钟 |
| `browser-logic`（6 分片，ubuntu + SwiftShader 软渲染） | **仅夜间定时**（18:30 UTC）或手动勾选 `browsers` | 红就是红 | 已删除 `continue-on-error`；已知只在软渲染上红的门走下面的显式隔离清单 |
| `browser-pixel`（4 分片） | 手动勾选 `pixel` 或 PR 打 `browser-gates` 标签 | 仅参考 | 依赖真 GPU 像素/本机基线，正式验收以本机真 GPU 全量 `npm run verify` 为准 |

为什么改：2026-12-17 的 `fix/polish24b` 一轮（run `49977362605`）里，`browser-logic` 6 分片跑完 4 个、
**14 条门重跑仍红**，分片 5 停在 `npx playwright install --with-deps chromium`（退出 100，未跑任何门——基础设施问题，
不是门缺陷，**不入隔离清单**），分片 3/6 跑满 300 分钟被取消；而旧配置整组 `continue-on-error`，运行页是一片绿。
现在：push/PR 只留可信托管；浏览器 logic 门进夜间定时、红就是红；软渲染已知红列清单、**单列为 ⏸ 隔离**
（不计失败、也不算通过，汇总表与 `::warning` 注解都写明），到期自动失效照常判红。

### 已知红 / 软渲染隔离清单（真值源 `probe/_quarantine.mjs`，到期日 UTC 00:00 起失效）

全部：owner `Hark` · 到期 **2027-01-31** · 证据 run `49977362605`（`fix/polish24b`，2026-12-17）。

| 分片 | 门（`probe/…`） | 观测到的红 |
|---|---|---|
| 1 | `runtime-edge-guard.mjs` | 依赖恢复后错误加载层未按断言淡出/不拦点击 |
| 1 | `panel-fold-guard.mjs` | 桌面 8 行行高实测 46/29/29/29/29/29/29/29，与基线不符 |
| 1 | `flower-perch-guard.mjs` | H4 夏季需读到蜀葵花与茎，当前季节没有蜀葵花 |
| 1 | `season-demo-guard.mjs` | exit=2 超时（568s→593s） |
| 1 | `festival-lanterns-guard.mjs` | 关灯会后三批挂灯 count 未归 0（[48,24,44]，festivalShow=0.68） |
| 2 | `pageerror-guard.mjs` | exit=2：启动完成且零 pageerror 断言失败 |
| 2 | `walk-guard.mjs` | TimeoutError：自由行走超时 |
| 2 | `aa-progressive-guard.mjs` | exit=2（单次跑到 3600s 上限） |
| 2 | `birds-guard.mjs` | exit=2（单次跑到 3600s 上限） |
| 2 | `fixed-timestep-guard.mjs` | exit=2：waitForFunction 超时 |
| 4 | `guide-guard.mjs` | TimeoutError：首次引导超时（重跑 1038s 仍红） |
| 4 | `ripple-bounds.mjs` | exit=1：涟漪池域断言红 |
| 4 | `pwa-cache.mjs` | exit=1：PWA 离线缓存断言红 |
| 4 | `macaw-guard.mjs` | 采样不足 10 帧：flutter=2, preen=4, tail=0 |

> 顺带止血（2026-12-17）：`preload-manifest-sync` 的 G3 在本机曾红 —— `assets/` 里还躺着两份被 `.gitignore` 忽略的旧 GLB（`WillowTree.glb`、`TaihuRock.glb`，零引用、不参与发布）。门是反向扫磁盘、不看 gitignore，所以这是**本机残留**不是产品回归。已把两份副本移到 `outputs/_diag/deprecated-assets/`（不入库、可随时移回），G3 恢复绿；不要把它们放回 `assets/`。

**这些不是「已修」也不是「可以不管」**：它们只是不再被静默吞掉。处置口径：

- 修复顺序按「多看几眼」：先 `node probe/<门>.mjs` 本机真 GPU 单跑对照；若只在软渲染上红 ⇒ 在清单里写清原因、到期前重评；
  若本机也红 ⇒ 是产品回归，修产品。到期未续期/未修复 ⇒ 夜间定时照常判红。
- 续期只许改 `expires` 并在提交信息写明为什么；**不许把新红门加进来充当绿灯**（纯 node / pixel 门永远不许进隔离）。
- 排查回归：`VERIFY_NO_QUARANTINE=1 node probe/verify-all.mjs --tag=logic --kind=browser`（忽略隔离，清单里的红照常判红）。
- 隔离项若某次通过了：verify-all 不再列它，请顺手从清单删除并在这里勾掉。

## 真 GPU 全量留档（2026-12-17 夜间 · 只读基线）

**设置**：独立 worktree 检出于 `8662920`（即本轮改动之前的 HEAD，工作树干净），`VERIFY_STRICT=1 node probe/verify-all.mjs`（STRICT ⇒ FLAKY 也判红）；全程独占，无其它浏览器任务并行。日志副本：`outputs/_diag/baseline-full-20261217.log`（外层汇总）与 `outputs/_diag/baseline-verify-inner-20261217.log`（门内明细），本地产物不入库。

**GPU 档**：ANGLE **Intel Iris Xe Graphics (D3D11)**，`pixelRatio=1`（`_harness` 在 Windows 默认 d3d11；本机双显卡时由 Chromium 选，本次挑到核显档，**不是 RTX 4060**）。所以像素/容差类门的读数按核显档解读。

**结果**：共跑了 **147 项**（当时真值源的全部门数；新树多一道纯 node `module-size-guard`，全量见上）—— **146 道 ✓ exit=0，1 道 ✗ 真红，隔离项一条都没被跳过（0 条 ⏸）**：

| 门 | 读数 | 定性 |
|---|---|---|
| `afterrain-guard`（浏览器 pixel） | ✗ exit=1，重跑仍红：彩虹横向跨度实测 **81.5%**，判据要求 45%~72%（`本轮实测 48~55%`）。其余 28 项 ✓ | **只在 D3D11 / Intel 核显档复现**。同一棵树、同一份探针换 `GARDEN_GL=vulkan` 后拿到 **RTX 4060 Laptop GPU（Vulkan 1.4）**，单跑 `afterrain-guard` **ALL PASS（29 项，跨度 58.9%）**。⇒ 不是产品回归、也不是纯软渲染问题，是**核显 D3D11 档的像素测量偏差**；测的是天空里虹的屏幕横向像素范围，受后端的色彩/采样差异影响。归类 = 硬件/后端相关的 pixel 门；处置 = 在 RTX/Vulkan 档上验收 pixel 结果，核显档的该门读数记为环境性红（到期日 2027-01-31，与隔离项同批重评）。**判据和阈值一个字没动**。 |

**顺带观察（不属基线失败）**：`GARDEN_GL=vulkan` 在 RTX 4060 上跑 `gl-warning-guard` 会红：console warning `THREE.WebGLRenderer: KHR_parallel_shader_compile extension not supported.` —— Vulkan 后端缺这个扩展，D3D11 档（核显与基线）该门是绿的。也就是说两个后端各有一条环境性差异：D3D11/核显红 `afterrain-guard`，Vulkan/RTX 红 `gl-warning-guard`；**Windows 默认 d3d11 档仍是正式口径**。

### 改后新树全量（2026-12-18 02:58 结束 · 硬化 + 减脂全部改动在位）

`VERIFY_STRICT=1 node probe/verify-all.mjs` 在**主工作区（当时含尚未提交的改动：16c/16d/16e、module-size-guard、docs、sw.js；随后已按小步拆成 `51b1e97`/`fe7ccbd`/`1a4ada9`/`07dde91` 与本笔，文件内容逐字节即该次全量所验的树）**独占跑完：**148 项里 147 项 ✓、1 项 ✗**，0 FLAKY、0 ⏸。日志 `outputs/_diag/verify-full-hardened-20261218.log`。

- 唯一红门仍是 `afterrain-guard`（exit=1，重跑仍红）：读数与基线**逐位相同** —— 彩虹横向跨度 81.5%，其余 28 项 ✓。同一读法、同一 Intel Iris Xe（D3D11，`pixelRatio=1`）档 ⇒ 与改动前基线一致，非本次改动引入；RTX 4060 / Vulkan 单跑 ALL PASS（29 项，58.9%）。
- 与人物/材质搬家直接相关的门全部 ✓：`runtime-edge-guard`（93/93，61.4s）、`stable-regression`（54.4s）、`figure-audit`（25.7s）、`figure-foot-guard`（66.5s）、`farwater-swing-guard`（32.8s）、`festival-lanterns-guard`（38.9s）、`context-restore`、`visit-carriage`（34 项，172.3s）、`smoke`（68.4s）、`pageerror-guard`（81.5s）、`gl-warning-guard`（16.8s）、`horse-motion` 等；`visit-edge-unit`、`actor-replay-unit`、`module-size-guard`、`docs-sentinel` 等在纯 node 段全绿。
- 结论：硬化三批纯搬家在真 GPU 全量下**无行为回归**；全量里唯一的红是核显 D3D11 档已知的像素测量偏差（同上）。
**隔离 14 条**：本次 D3D11 核显全量里没有一条落到 ⏸（`panel-fold`、`flower-perch`、`season-demo`、`festival-lanterns`、`aa-progressive`、`pwa-cache`、`ripple-bounds`、`fixed-timestep`、`macaw`、`macaw-wing` 等 14 条清单门都 ✓ 通过）—— 说明它们多数在真 GPU 下可绿，隔离只对软渲染失败分支生效；逐条修复/改判 pixel 仍按下一步 1 执行，到期照常失效。
## 下一步（只在这里更新，不再新增 HANDOFF）

1. **隔离 14 条（到期 2027-01-31）**：待逐条定性 —— 软渲染专用判据改判 pixel、机制不可靠的修产品；到期自动失效照常判红。真 GPU 全量结果见上方「真 GPU 全量留档」一节（146/147 绿，唯一红门 `afterrain-guard` 只在 Intel 核显 D3D11 档复现，RTX 4060/Vulkan 单跑全过）。
2. **减脂（已完成 2026-12-17）**：README 863→180 行（总览 + 索引，正文分五卷进 `docs/`）；`CHANGELOG.md` 801→202 行（最近滚动窗口 + 最近两版 1.3.0/1.2.0，更早两卷归档）；债务看板 [DEBT.md](DEBT.md)（建账时模块债 22 · 函数债 63，机器可复核；批四至批十一已还八笔，模块债 22 → 14；批十二把 12a-presets 1430→972 行只降不销账；批十三 08d-tour 1160→608 行已还清并销账；批十四 12a-presets 972→758 行已还清并销账；批十五 01-materials 1183→784 行已还清并销账；批十六 14-props 1299→752 行已还清并销账；批十七 08c-aquatic 1084→764 行已还清并销账；批十八 08-assemble 1019→658 行已还清并销账；批十九 15f-flower-garden 1148→511 行已还清并销账；批二十 12b-sky 1125→793 行已还清并销账；批二十一 06l-orchard 1026→237 行已还清并销账；批二十二 15c-horse-life 1112→744 行已还清并销账；批二十三 08b-figures 2005→1788 行只降冻结值（硬限未销账）；批二十四 08b-figures 1788→1483 行退出硬限、仍属软限台账；批二十五 08b-figures 1483→1297 行只降冻结值（软限未销账）；批二十六 08b-figures 1297→795 行 ≤800 已还清并销账）；`docs/archive/ROADMAP-2026.md` 归档。
3. **硬化（进行中，批一至批二十六已提交）**：已立 `probe/module-size-guard.mjs`（纯 node：软 800 / 硬 1500 / 单函数 120，台账只许降不许升，硬限到期 2027-03-31）；`src/16-actors.js` 6080→4649（搬出 `16c-actor-ik` / `16d-actor-finish` / `16e-actor-defs`）；2026-12-18 批四把 `06j-herbs.js` 末尾雾絮场（187 行）搬去 `src/06j-mist.js`（844→659 行）；批五把 `03-factory.js` 窗棂与小木作（331 行）搬去 `src/03a-windows.js`（856→528 行）；批六把 `01b-textures.js` 尾部花木/器物/宫灯贴图（357 行）搬去 `src/01c-textures-flora.js`（881→529 行）；批七把 `04-buildings.js` 厅堂陈设（114 行）搬去 `src/04a-hall-furnishing.js`（858→747 行）；批八把 `06h-rock.js` 特置立峰整簇（565 行）搬去 `src/06h-hero-stone.js`（923→361 行）；批九把 `11c-ux.js` 轻提示/反馈出口整簇（146 行）搬去 `src/11c-feedback.js`（807→664 行）；批十把 `15b-horse-rig.js` 补件/上花纹/伪蒙皮整簇（472 行）搬去 `src/15h-horse-skin.js`（1006→537 行）；批十一把 `15e-stable.js` 院外两条花街路 + 石灯笼桩位表/预建灯整簇（745 行）搬去 `src/15i-stable-road.js`（1305→560 行）；批十二把 `12a-presets.js` 尾部叠加特效门控 / 自然节拍 / 余韵状态机整簇（456 行）连同纯数学小件 `_clamp01` / `_sstep` / `sunAltDeg`（7 行）搬去 `src/12k-gates.js`（1430→972 行，仍超软限 800 ⇒ 冻结值只降不销账）；批十三把 `08d-tour.js` 前段步行环线 / 机位飞行 / 开场运镜 / 机位表整簇（原 L19–573，555 行）搬去 `src/08g-walk-cam.js`（1160→608 行，落入软限内并销账）；批十四把 `12a-presets.js` 的时段预设 `ENV_TIME` 与季节预设 `ENV_SEASON` 两张纯数据表（原 L420–636，217 行）连同只被 `ENV_TIME` 的 `dusk` 档引用一次的 `DUSK_WARM`（原 L211，一行）搬去 `src/12l-time-season.js`（972→758 行，落入软限内并销账）；批十五把 `01-materials.js` 前段水面反射 shader / 辅助 pass 状态 / 高度雾 uniform 登记 / 季节色调登记 / 远山材质整簇（原 L9–412，404 行）搬去 `src/01a-surface.js`（1183→784 行，落入软限内并销账）；批十六把 `14-props.js` 的 ⑤ 香炉 ～ ⑩ 花街铺地整簇几何工厂（原 L582–1130，549 行）连同私有抖动流 `PR`/`jr`/`TAU3`（原 L21–25）一起搬去 `src/14a-props-craft.js`（1299→752 行，落入软限内并销账；`jr`/`TAU3` 补 export 经门面 import 回同一绑定，抽取序列一位不变）；批十七把 `08c-aquatic.js` 的停栖蜻蜓群 + 荷花费/泳龟/水禽预抽纯声明簇（原 L40–367，328 行）搬去 `src/08h-aquatic-fauna.js`（1084→764 行，落入软限内并销账；`LR`/`lrr` 有状态闭包原名留在新模块、只以别名 `LOTUS_RNG`/`AQUATIC_LRR` 转出、门面 `as` 回原名 ⇒ 同一份流）；批十八把 `08-assemble.js` 的特置立峰·云根整簇（原 L493–862，370 行：`HERO_POS` 预计算 + 石矶 + 主峰 + 两伴石 + 石根草叶 + 「云根」石刻 + 近观机位回填）搬去 `src/08i-hero-stale.js`（1019→658 行，落入软限内并销账；`unshift` 插队登记点留在 `08-assemble` 原位，`heroStones` 353 行函数体逐字节未改、`HERO_POS` 仍是 `export let` 同一绑定）；批十九把 `15f-flower-garden.js` 的花圃底稿簇（原 L36–679，644 行：`FG`/`DRIFTS`/`SPECIES`/`MUM_BY_DRIFT`/`TER`/`GARDEN2_ON`、几何小工 `headGeo`~`terraceTop`、`plantSpecies`、贴图 `canvasTex`/`iceCrackTex`/`huajieTex`、`pathRibbon`/`plazaPatch`/`terraceTop`，与私有抖动流 `mulberry32(41)`）原样搬去 `src/15j-garden-flora.js`（1148→511 行，落入软限内并销账；`gy`/`stoneGeo`/`_m4` 以别名 `gardenY`/`gardenStoneGeo`/`gardenM4` 转出、门面 `as` 回原名 ⇒ 同一绑定；余部 `makeFlowerGarden`/`tickFlowerGarden` 与 `GARDEN_BANANA` 等一行未改）；批二十把 `12b-sky.js` 的流星雨整段（原 L811–1125，315 行：`METEORS`、私有随机流 `mulberry32(20261010)`、粒子状态数组、`mtSpawn`、模块期建网格、`_mtOn`/`setMeteorsForce`/`meteorState`/`tickMeteors`）与闪电共用的 `skyAt` 工具（原 L67–84）原样搬去 `src/12m-meteors.js`（349 行，只依赖 vendor/02-scene/00-config），`12b-sky.js` 1125→793 行落入软限内并销账；`12b-sky` 的 `bindSkyEnv` 同行转发 `bindMeteorEnv(state)` ⇒ `12-env` 注入点与调用方零改动，`tickFireworks` 122 行仍留 `12b`；批二十一 把 `06l-orchard.js` 的桃树骨架 `makePeachTree`（773 行整函数：私有流 `mulberry32((round(x*1000)*73856093) ^ (round(z*1000)*19349663))`、根颈斜根、主枝三级枝、枯枝挂灯、冠层壳、桃叶、桃花三态、桃果落瓣、青梅分支）连同它 push/读的状态（`treeLanternInsts`/`budMeshes`/`witheredMeshes` 三份数组、`TREE_LANTERN_MAT`/`MATB`、`FRUIT_STAGE_ON`）与 `baseY` 注释原样搬去 `src/06o-peach-tree.js`（800 行整，只依赖 vendor/00-config/06k-willow/01-materials/03-factory/06c-organs），`06l-orchard.js` 1026→237 行落入软限内并销账；状态归新模块持有、`06l` import 回同一引用再原样转出（`06i-trees` 门面与调用方零改动），`installFruitStages()`/`applyFruitStages` 仍留 `06l`；批二十二 把 `15c-horse-life.js` 的生命行为层（原 L23–391 共 369 行：`HORSE_LIFE` 状态机与 `_sr` 私有流、白雾网格 `horseBreathMesh`、`HORSE_GAIT`/`GAIT_OFFSET`/`gaitPose`/`updateHorseGait` 步态相位、`_horseBlobMat`/`attachHorseBlob` 贴地软影、`tickStableLife` 153 行整函数含冬季白气 `BREATH.vis`/`breathFade(u)`）原样搬去 `src/15k-horse-behavior.js`（378 行，只依赖 00-config/15b-horse-rig/15a-shared/06n-breath/vendor、不 import `15c`），`15c-horse-life.js` 1112→744 行落入软限内并销账；`_tinkerWarned` 仍被余部读写故留 `15c`，十四个导出名由 `15c` 先 import 再 export 列表原样转出（`15-stable`/`15d`/`15e` 与探针零改动），`(anon#21)/(anon#22)` 因序号前移改键、冻结值不变；批二十三 把 `08b-figures.js` 末尾的人物动作状态机（原 L15 的 `_SIDES` + 原 L1788–2005 共 219 行：`figSmooth`/`figHash`/`figWin`/`figActInit` 与 `tickFigureAction` 153 行整函数）原样搬去 `src/08j-figure-acts.js`（225 行，只依赖 00-config 的 `TAU`、不 import `08b`），`08b-figures.js` 2005→1788 行（仍 >1500 属硬限台账，冻结值只降、未销账）；`tickFigureAction` 由 `08b` 先 import 再 export 列表原样转出（`11-loop.js` 与探针零改动），函数键改归属 `08j-figure-acts.js`、冻结值不变；二十批都在原位只留门面转出、调用方零改动 —— 模块债 22 → **4**（十八笔真正还掉，批十二只降冻结值；批二十三 08b 2005→1788 只降未销账；批二十四 把 `08b-figures.js` 的材质/贴图/躯干小工簇（原 L102–L408 共 307 行：`figMat`/`figSilk` 丝绸 sheen/`addHemFlutter` 袍摆随风/`figFaceTexture` 137 行脸贴图/`figClothTexture`/`profR` 等 13 个导出）原样搬去 `src/08k-figure-dress.js`（314 行，只依赖 vendor 的 THREE 与 `01-materials.js` 的 WIND、不 import `08b`），`08b-figures.js` 1788→1483 行首次降到 ≤1500、退出硬限台账（硬限剩 3 个），仍 >800 属软限台账、冻结值只降未销账；08b 删去 `WIND` import，以一行 import 接回 10 个仍被余部使用的绑定（调用点、`08j-figure-acts.js` 与探针零改动），函数键 `figFaceTexture` 改归属 `08k`、冻结值不变；批二十五 把 `08b-figures.js` 的看烟花一家 watcher 簇（原 L1298–L1483 共 186 行：`FW_AIM`/`watchYaw`/`WATCHERS`/`wrapWatcher`/`buildWatchers` 48 行/`updateWatchers` 78 行）逐行原文搬去 `src/08l-figure-watchers.js`（197 行，原文两个 `export function` 原样保留；单向 import `08b` 的 `WR`/`makeScholar`/`makeChildScholar`/`driveWalkers`，不成环），`08b-figures.js` 1483→1297 行（−186，只降，仍 >800 属软限台账），删 `ENV` import 与 `setGoPiecesVisible`、为上述三个被 08l 调用的函数加 `export `（函数体未改）；`08-assemble.js` 的 import 改指 `./08l-figure-watchers.js`（调用点不动，11-loop 零改动）；`sw.js` 101 模块 / `CACHE v99` —— 模块债 22 → **3**（全是硬限：16-actors 4649 / 11-loop 3255 / 12-env 1879；十九笔已还清，批十二/二十三/二十四/二十五只降冻结值、未销账；**`08b-figures.js` 1297→795 行已还清并销账**）。批二十六 把 `08b-figures.js` 的共享状态（原 L22–L104：`jr`/`WR`、`FIG_HAIR`、`FIG_PALETTE`、造型与服色注释）与 `figures` 数组 + `makeScholar`（原 L117–L539，422 行）逐行原文搬去 `src/08m-figure-makers.js`（516 行，原文 6 处 export 原样；只吃 `THREE`/`mesh`/`groundHeight`/`TAU`/`mulberry32` 与 `08k` 的 10 名绑定，不 import 08b），`08b-figures.js` 1297→795 行（−502，≤800）以一行 import + 一行 export 原样转出同一绑定（`08-assemble`/`08l`/`16d`/`main` 零改动，`buildFigures()` 原位不动、`jr()` 次数与次序不变），`00-config` import 去掉 `mulberry32`；台账删 `08b-figures.js` 条目、函数键 `makeScholar` 改归属 `08m-figure-makers.js`（冻结值 422 不变）；`sw.js` 101 模块 / `CACHE v99`。**下一批**：`16-actors.js` 的 `advance`（约 965 行）、`tickVisit`（约 611 行）两个超大函数，以及 `11-loop.js`、`12-env.js` 两个超限硬限模块与 08b 余部零散函数（3 个模块债 / 63 个函数债，见 [DEBT.md](DEBT.md)）；每批仍按「纯搬家 → 逐帧/行为门 → 台账只降 → 文档同步」一批一提交。

## 分支落后自检（开工前）

```powershell
git fetch origin
git rev-list --left-right --count HEAD...origin/master   # 左=领先，右=落后；右 > 0 先 rebase/merge 再开工
node probe/docs-sentinel.mjs --branch                      # 同一判断的机器版：只读本地 origin/master，不联网；落后即 exit 1
```

计划类/审计类文档里的临时工作分支（`hark/...`、`fix/polish24b` 等）是否还在、是否领先/落后，一律以上面命令的现时输出为准，不在文档里记分支状态。

## 文档地图（2026-12-17 起）

- 活文档（`docs/` 顶层，带 `status: active` 状态头，12 篇）：本页 `STATUS.md`、[SCENE-GUIDE.md](SCENE-GUIDE.md)（写意边界）、
  [PARALLEL-WORKFLOW.md](PARALLEL-WORKFLOW.md)、[RELEASE.md](RELEASE.md)、[art-license.md](art-license.md)、
  [SHARE-2026-12-24.md](SHARE-2026-12-24.md)，以及 2026-12-17 从 README 正文分出的五卷：
  [FEATURES.md](FEATURES.md)（实现了什么）、[RENDERING.md](RENDERING.md)（渲染与性能）、[STRUCTURE.md](STRUCTURE.md)（结构树与代码地图）、
  [VERIFICATION.md](VERIFICATION.md)（门禁与测试）、[ENGINEERING-NOTES.md](ENGINEERING-NOTES.md)（工程决策与拆模块通则），
  加上债务看板 [DEBT.md](DEBT.md)。
- README 原文全文备份在 `outputs/_diag/README.before-slim-2026-12-17.md`、CHANGELOG 切前备份在 `outputs/_diag/changelog-rotate-20261217.before.md`（本地产物，不入库）。
- 归档（`docs/archive/`，`archived`/`superseded`，只读）：29 篇 `HANDOFF-*.md` + 14 篇历史评审/审计/计划/清单/规格
  （`REVIEW-*`、`QUALITY-AUDIT-*`、`EVIDENCE-*`、`gate-map-*`、`refactor-plan-*`、`constraints-and-upgrades`、
  `characters-asset-spec`、`guest-visit-choreography`、`desktop-optimization-audit-*`、`MOBILE-DEVICE-CHECKLIST`、
  `real-device-acceptance-checklist`、`给本机AI的指令`（superseded：手工发布步骤已被 `RELEASE.md` 取代））。
- 证据（豁免状态头，不是说明文档）：`docs/gate-evidence/`；配图：`docs/cover.jpg`、`docs/night.jpg`、`docs/pond.jpg`、`docs/school.jpg`。
- 契约与总览：[AGENTS.md](../AGENTS.md)（唯一常驻规则）、[README.md](../README.md)（总览）、[CHANGELOG.md](../CHANGELOG.md)。
