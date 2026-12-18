<!-- status: active · last-verified: 2026-12-18 · owner: Hark -->

# 债务看板 · DEBT

> 只记**机器能复核**的债：每一格都能用命令重算。现状与下一步见 [STATUS.md](STATUS.md)。
> 规矩的牙齿是门禁 `probe/module-size-guard.mjs`（纯 node / acorn / <1s，已登记进全量 SUITES 与 `verify:quick`）。

## 怎么用

```powershell
node probe/module-size-guard.mjs            # 判据 G0–G6 + 8 项自检，ALL PASS / FAILED
node probe/module-size-guard.mjs --debt     # 列全部超限条目（模块 + 函数）
node probe/module-size-guard.mjs --ledger   # 按当前磁盘重新生成台账行（只用于还债后**调低**冻结值）
```

## 规则（为什么这样定）

- **软限**：单文件 ≤ **800** 行、单函数（带块体）≤ **120** 行。超限的现存条目登记在台账里，**只许降不许升** —— 新增超限文件或函数直接判红，改了别人的既有大函数（变长 1 行）也判红。
- **硬限**：单文件 ≤ **1500** 行。超硬限的条目带到期日 `2027-03-31`（UTC 00:00）；到期后仍 > 1500 行判红。到期日与台账都是 `probe/module-size-guard.mjs` 里的常量，这里不复制数字真值以外的结论。
- **还债**：拆小了就同步把台账里的冻结值调到实测（只调低）；降到限内/函数搬家的旧键由门禁提示"可销账"，从台账删掉即可。
- **口径**：模块行数 = `\n` 个数（与 `gate-count-sync` 的 srcLines 同口径）；函数长度 = 结束行 − 起始行 + 1（含签名行）。匿名函数按同文件出现顺序记 `(anon#N)`，在它前面插新的大匿名函数会改序号 ⇒ 门会报"新债"，届时人工核对台账。
- **不是洁癖**：体量是"敢改"的天花板。拆模块时真正的风险不是行数，而是**行为漂移**与**顶层求值顺序**，所以每次纯搬家都要过行为等价证据（人物：`actor-replay-unit` 逐帧基线 + `runtime-edge-unit` / `visit-edge-unit` / `visit-carriage-guard`），拆法见 [ENGINEERING-NOTES.md](ENGINEERING-NOTES.md) 附录。

## 模块债（> 800 行，共 8 个）

| 模块 | 行数 | 档位 | 处置 |
|---|---:|---|---|
| `16-actors.js` | 4649 | 硬限（>1500） | 到期 2027-03-31 前拆到 ≤1500 行；只许降不许升 |
| `11-loop.js` | 3255 | 硬限（>1500） | 到期 2027-03-31 前拆到 ≤1500 行；只许降不许升 |
| `08b-figures.js` | 2005 | 硬限（>1500） | 到期 2027-03-31 前拆到 ≤1500 行；只许降不许升 |
| `12-env.js` | 1879 | 硬限（>1500） | 到期 2027-03-31 前拆到 ≤1500 行；只许降不许升 |
| `15f-flower-garden.js` | 1148 | 软限 | 只许降不许升；降到 ≤800 行后从台账销账 |
| `12b-sky.js` | 1125 | 软限 | 只许降不许升；降到 ≤800 行后从台账销账 |
| `15c-horse-life.js` | 1112 | 软限 | 只许降不许升；降到 ≤800 行后从台账销账 |
| `06l-orchard.js` | 1026 | 软限 | 只许降不许升；降到 ≤800 行后从台账销账 |

## 函数债（> 120 行，共 63 个）

| 函数 | 行数 | 所在模块 |
|---|---:|---|
| `advance` | 965 | `16-actors.js` |
| `frameWork` | 781 | `11-loop.js` |
| `makePeachTree` | 773 | `06l-orchard.js` |
| `buildAquatic` | 683 | `08c-aquatic.js` |
| `tickVisit` | 611 | `16-actors.js` |
| `makeStable` | 537 | `15e-stable.js` |
| `createSoundscape` | 518 | `11d-sound.js` |
| `makeWillow` | 512 | `06k-willow.js` |
| `makeStableRoad` | 511 | `15i-stable-road.js` |
| `makeYuanxiangHall` | 488 | `04-buildings.js` |
| `createPostcards` | 456 | `11e-postcard.js` |
| `makeTaihuHeroGeo` | 438 | `06h-hero-stone.js` |
| `makeFlowerGarden` | 438 | `15f-flower-garden.js` |
| `applyEnv` | 431 | `12-env.js` |
| `makeScholar` | 422 | `08b-figures.js` |
| `heroStones` | 353 | `08i-hero-stale.js` |
| `makeChineseRoof` | 317 | `03-factory.js` |
| `updateMacaws` | 291 | `08f-macaw.js` |
| `tickCarriage` | 278 | `16-actors.js` |
| `makeLanterns` | 273 | `12d-lantern.js` |
| `makeSeatedScholar` | 270 | `08b-figures.js` |
| `createWalk` | 269 | `11a-walk.js` |
| `makeSkyMat` | 259 | `02-scene.js` |
| `makeCarriage` | 257 | `15d-carriage.js` |
| `loadActor` | 256 | `16-actors.js` |
| `loadStableHorses` | 255 | `15c-horse-life.js` |
| `(anon#2)` | 246 | `16-actors.js` |
| `(anon#21)` | 236 | `15c-horse-life.js` |
| `(anon#22)` | 233 | `15c-horse-life.js` |
| `buildViewpoints` | 211 | `08g-walk-cam.js` |
| `separateLilyPads` | 210 | `08c-aquatic.js` |
| `(anon#8)` | 207 | `08g-walk-cam.js` |
| `mergeStatics` | 195 | `09-lights.js` |
| `makeStoneTableSet` | 195 | `14-props.js` |
| `makeWisteria` | 180 | `06j-herbs.js` |
| `makeRainbowMesh` | 176 | `02-scene.js` |
| `makePond` | 176 | `05-water.js` |
| `makeBamboo` | 174 | `06j-herbs.js` |
| `makeLensWeather` | 166 | `06b-atmos.js` |
| `makeAquatic` | 164 | `06j-herbs.js` |
| `makeLotusPod` | 161 | `06m-banana.js` |
| `(anon#30)` | 158 | `11-loop.js` |
| `initSceneBar` | 158 | `11c-ux.js` |
| `(anon#12)` | 156 | `08c-aquatic.js` |
| `makeDistantHills` | 155 | `07-ground.js` |
| `tickFigureAction` | 153 | `08b-figures.js` |
| `tickStableLife` | 153 | `15c-horse-life.js` |
| `huajieTex` | 152 | `15f-flower-garden.js` |
| `(anon#7)` | 150 | `15f-flower-garden.js` |
| `initDrawerUI` | 148 | `main.js` |
| `figFaceTexture` | 137 | `08b-figures.js` |
| `applyWeatherTo` | 135 | `12a-presets.js` |
| `makeArchBridge` | 132 | `05-water.js` |
| `markLiverySkin` | 132 | `16d-actor-finish.js` |
| `(anon#7)` | 129 | `16d-actor-finish.js` |
| `makeMistField` | 127 | `06j-mist.js` |
| `createVista` | 127 | `11b-vista.js` |
| `applyTinkerPose` | 126 | `15b-horse-rig.js` |
| `installSnow` | 124 | `12f-season.js` |
| `birdStep` | 123 | `08e-birds.js` |
| `tickFireworks` | 122 | `12b-sky.js` |
| `makeCorridor` | 121 | `04-buildings.js` |
| `makeStableExitRoad` | 121 | `15i-stable-road.js` |

## 行为等价证据（2026-12-17 硬化批）

| 批次 | 搬出 | 判据 | 结果 |
|---|---|---|---|
| 批一 | `src/16c-actor-ik.js`（31 节点 · 292 行） | `actor-replay-unit` 六条逐帧基线、`unit:actor`、`runtime-edge-guard` 93 项、`visit-edge-unit`、`visit-carriage-guard` | 全过（之后每批复跑） |
| 批二 | `src/16d-actor-finish.js`（37 节点 · 769 行） | 同上 + `runtime-edge-unit` 39 项（主仆服饰正则改读新文件） | 全过 |
| 批三 | `src/16e-actor-defs.js`（7 节点 · 410 行：`DEFS_RAW` 与 6 个路线常量） | `actor-replay-unit` 27 项（含 6 条逐帧基线）、`unit:actor`、`runtime-edge-unit` + `visit-edge-unit`、`check`、`eslint`、`import-audit`、`sw-module-unit` | 全过 |
| 批四 | `src/06j-mist.js`（187 行，原 06j-herbs L658–844 逐字节未改：`makeMistSpriteTex` / `MIST_WHITE` / `MIST` / `makeMistField`） | 拆前 `06j-herbs.js` 844 行 → 拆后 656 行（另在 06j-herbs 留 3 行转出：import + export 同一批绑定，调用方零改动）；`import-audit`（79 模块）、`npm run check`、`eslint`、`unit:core` 390 / `unit:light` 245、`sw-module-unit` 5；`module-size-guard` G2 模块债 22→21（`06j-herbs` 销账；`makeMistField` 键随搬家改归属到 `06j-mist.js`，冻结值 127 不变） | 纯 node 段全过；行为门（smoke / mist-guard / 真 GPU 全量）见 CHANGELOG 批四条目 |
| 批五 | `src/03a-windows.js`（331 行原文，原 03-factory L467–797；+7 行头注释 +5 行 import = 344 行；6 个对外符号仅补 `export` 关键字） | 拆前 `03-factory.js` 856 行 → 拆后 528 行（原位留 2 行门面转出：import + export 同一批绑定，调用方零改动）⇒ ≤800 销账；`audit-fix-unit` 33 pass（芯仔两条断言改读 03a-windows，断言本身一条没动）、`import-audit` PASS（80 模块）、`eslint` 0 错、`npm run check` PASS、`module-size-guard` ALL PASS（模块债 20）、`sw-module-unit` 5 pass、`unit:core` 390 / `unit:light` 245、`unit:actor` 17、`gate-tags-unit` 12、`gate-count-sync` / `docs-sentinel` ALL PASS |
| 批六 | `src/01c-textures-flora.js`（原 01b-textures.js L525–881，357 行原文逐字节未改：`makeWillowCurtainTex` / `makePeachPetalTex` / `makeLotusPetalTex` / `makePlumPetalTex` / `makePlumBarkTex` / `makeBlueWhiteTex` / `makePalaceSilkTex` / `makeLampGlowTex` 与 4 个懒缓存 `_*Tex`；头注释 7 行 + 2 行 import；365 行） | 拆前 `01b-textures.js` 881 行 → 拆后 529 行（末尾留门面 3 行：注释 + import + export 同一批绑定，`01-materials.js` 调用方零改动）⇒ ≤800 销账；`import-audit` PASS（81 模块）、`eslint` 0 错、`npm run check` PASS、`module-size-guard` ALL PASS（模块债 19）、`sw-module-unit` 5 pass、`unit:core` 390 / `unit:light` 245 / `unit:actor` 17、`gate-tags-unit` 12、`gate-count-sync` / `docs-sentinel` ALL PASS、`npm test` 无头 smoke 57 项 ALL PASS |
| 批七 | `src/04a-hall-furnishing.js`（原 04-buildings.js L15–128，114 行原文逐字节未改：`HALL_FURNISH_ON` 补 `export` 后 + `makeHallFurnishing`；头注释 7 行 + 3 行 import；123 行） | 拆前 `04-buildings.js` 858 行 → 拆后 747 行（原位留 3 行门面：注释 + import + export 同一批绑定；`08-assemble.js` / `main.js` 调用方零改动；去掉只被陈设段用到的 `HALL_GLOW` import）⇒ ≤800 销账；`import-audit` PASS（82 模块）、`eslint` 0 错、`npm run check` PASS、`module-size-guard` ALL PASS（模块债 18）、`sw-module-unit` 5 pass、`unit:core` 390 / `unit:light` 245 / `unit:actor` 17、`gate-tags-unit` 12、`gate-count-sync` / `docs-sentinel` ALL PASS、`npm test` 无头 smoke 57 项 ALL PASS |
| 批八 | `src/06h-hero-stone.js`（原 06h-rock.js L12–576，565 行原文逐字节未改：横幅注释 + `hash3i` / `vnoise3` / `fbm3` / `segDist` / `surfaceNets` + `makeTaihuHeroGeo`；仅给原私有的 `hash3i` / `vnoise3` / `segDist` 补 `export`；头注释 6 行 + 2 行 import；574 行） | 拆前 `06h-rock.js` 923 行 → 拆后 361 行（原位留 3 行门面：注释 + import + export 同一批绑定；`05-water` / `06-vegetation` / `06j-mist` / `08-assemble` / `15f-flower-garden` 调用方零改动；去掉只被立峰簇用到的 `mulberry32` import）⇒ ≤800 销账；函数键 `06h-rock.js :: makeTaihuHeroGeo` 改归属为 `06h-hero-stone.js :: makeTaihuHeroGeo`（438 行不变）；`probe/audit-fix-unit.mjs` 两处桩链同步（00-config 桩正则容忍可选 `mulberry32`、追加 `06h-hero-stone` 门面桩，不断言弱化）；`import-audit` PASS（83 模块）、`eslint` 0 错、`npm run check` PASS、`module-size-guard` ALL PASS（模块债 17）、`audit-fix-unit` 33 pass、`sw-module-unit` 5 pass、`unit:core` 390 / `unit:light` 245 / `unit:actor` 17、`gate-tags-unit` 12、`gate-count-sync` / `docs-sentinel` ALL PASS、`npm test` 无头 smoke 57 项 ALL PASS |
| 批九 | `src/11c-feedback.js`（原 11c-ux.js L114–240 + L468–486，146 行原文逐字节未改：`⑤ 轻提示` `toast` / `feedback` / 队列 `enqueue` / `drain` / `armHide` / `showToast` / `FEEDBACK_CSS` / `ensureFeedbackCss` + 随注入表共用的 `SHORTCUT_CSS`；仅给原私有的 `ensureFeedbackCss` 补 `export`；头注释 7 行 + 1 行 import `MOTION` + 两段之间空行 + 1 行说明注释；157 行） | 拆前 `11c-ux.js` 807 行 → 拆后 664 行（原位留 3 行门面：注释 + import + export 同一批绑定 `toast` / `feedback`；`11-loop.js` 调用方零改动；去掉只被 toast 簇用到的 `MOTION` import）⇒ ≤800 销账；函数键 `11c-ux.js :: initSceneBar` 158 行保留；`probe/feedback-guard.mjs` 动态 `import('./src/11c-ux.js')` 取 `m.feedback` 经门面照旧可用、`hint-guard` / `runtime-edge-unit` 静态读源文本的断言不动；`import-audit` PASS（84 模块）、`eslint` 0 错、`npm run check` PASS、`module-size-guard` ALL PASS（模块债 16）、`feedback-guard` / `hint-guard` / `runtime-edge-unit` / `narrow-occlusion-guard` 复跑、`sw-module-unit` 5 pass、`unit:core` 390 / `unit:light` 245 / `unit:actor` 17、`gate-tags-unit` 12、`gate-count-sync` / `docs-sentinel` ALL PASS、`npm test` 无头 smoke 57 项 ALL PASS |
| 批十 | `src/15h-horse-skin.js`（原 15b-horse-rig.js L493–964，472 行原文逐字节未改：「补零件 + 上花纹 + 伪蒙皮」—— `taperedTube` / `snapAnchor` / `sideSurfacePoint` / `lowestSurfacePoint` / `HORSE_ANCHOR_APPROX` / `decorateHorseGeometry` / `horseWeights` / `horsePivots` / `bakeHorseShading` / `installHorseRig`；只吃 THREE / mergeGeometries / mulberry32；头注释 8 行 + 2 行 import + 空行 + 472 行原文，482 行） | 拆前 `15b-horse-rig.js` 1006 行 → 拆后 537 行（原位留 3 行门面：注释 + import + export 同一批绑定十名；`15-stable.js` / `15c-horse-life.js` 调用方零改动；去掉只被搬出段用到的 `mergeGeometries` 与 `mulberry32` import）⇒ ≤800 销账；函数键 `'15b-horse-rig.js :: applyTinkerPose': 126` 保留，新文件无 >120 行函数（decorateHorseGeometry 95 / bakeHorseShading 84 / installHorseRig 84）；`import-audit` PASS（85 模块）、`eslint` 0 错、`npm run check` PASS（85 模块）、`module-size-guard` ALL PASS（模块债 15 · 函数债 63）、`sw-module-unit` 5 pass、`art-license-unit` + `sound-module-unit` + `runtime-edge-unit` 50 pass、`unit:core` 390 / `unit:light` 245 / `unit:actor` 17、`gate-tags-unit` 12、`ux-pure-unit` 33、`gate-count-sync` / `docs-sentinel` ALL PASS、`npm test` 无头 smoke 57 项 ALL PASS |
| 批十一 | `src/15i-stable-road.js`（原 15e-stable.js L18–762，745 行原文逐字节未改：「院外两条花街路 + 路旁石灯笼桩位表 / 预建灯」—— `makeStableExitRoad` / `stableRoadLampSpots` / `prebuildStableRoadLamps` / `makeStableRoad`，连同块内原有的 `import { STABLE_ROAD_PTS, STABLE_EXIT_PTS } from './15a-shared.js'` / `import { markArtLicense } from './art-license.js'` / `export { STABLE_ROAD_PTS, STABLE_EXIT_PTS }` 三行原样在内；头注释 7 行 + 9 行 import + 空行 + 745 行原文，762 行） | 拆前 `15e-stable.js` 1305 行 → 拆后 560 行（只留 `makeStable` 马厩整组 + 它用到的 import；原位留 3 行门面：注释 + import + export 同一批绑定六名；`15-stable.js` 门面与 `08-assemble.js` 调用方零改动；源文件 import 收敛为 makeStable 真正用到的 8 条，去掉只被搬出段用到的 `mergeGeometries` / `mulberry32` / `pavingNormalTex` / `loadAssetOnce` / `ACTIVE_QUALITY / renderer / world` / `worldLights` / `markCasterBoxDirty` / `box`）⇒ ≤800 销账；函数键 `makeStableExitRoad` 121、`makeStableRoad` 511 改归属到 `15i-stable-road.js`（冻结值不变），`makeStable` 537 留在 `15e-stable.js`；新文件 >120 行函数仅 makeStableExitRoad 121 与 makeStableRoad 511 两键（已入账），stableRoadLampSpots 23 / prebuildStableRoadLamps 23 不入账；`probe/art-license-unit.mjs` ④ 改读 `src/15i-stable-road.js`（断言本身未改）；`import-audit` PASS（86 模块）、`eslint` 0 错、`npm run check` PASS（86 模块）、`module-size-guard` ALL PASS（模块债 14 · 函数债 63）、`sw-module-unit` 5 pass、`art-license-unit` + `sound-module-unit` + `runtime-edge-unit` 50 pass、`unit:core` 390 / `unit:light` 245 / `unit:actor` 17、`gate-tags-unit` 12、`ux-pure-unit` 33、`gate-count-sync` / `docs-sentinel` ALL PASS、`npm test` 无头 smoke 57 项 ALL PASS |
| 批十二 | `src/12k-gates.js`（原 12a-presets.js L975–1430 共 456 行原文逐字节未改：「叠加特效的统一门控 / 自然节拍门控 / 余韵状态机」—— `waterSunGates` / `fxGates` / `dewWebGate` / `dewWebLayout` / `FIREFLY_WX` / `natureGates` / `windNature` / `lotusDropK` / `koiBreachRate` / `KOI_SWIM` 与 `koiSpeedMul` / `koiDepthBase` / `koiCruiseDepth` / `koiBreachWeight` / `koiPitchTarget` / `koiBeat` / `koiOrbitDir` / `soundPlan` / `footstepVoice` / `HUMID_DEFAULT` / `airHumidity` / `aerialFromHumidity` / `LINGER` / `lingerInit` / `lingerReset` / `lingerStep` / `SURFACE_EPS` / `SurfaceGate` / `lingerEff`，连同私有 `_slew` / `_SG_N`；再加同文件 L686–692 共 7 行的纯数学小件 `_clamp01` / `_sstep` / `sunAltDeg`——仅给原私有的 `_clamp01` / `_sstep` 补 `export` 关键字；头注释 7 行 + 7 行小件 + 1 空行 + 456 行原文 = 471 行，零 import） | 拆前 `12a-presets.js` 1430 行 → 拆后 972 行（原位留门面：L683–687 五行注释+import+export 取回 `_clamp01` / `_sstep` / `sunAltDeg`，L970–972 三行注释+import+export 转出 29 个门控名；原尾巴不在其余代码里被引用，依赖方向单向 12a → 12k 无环，调用方 `12-env` / `12e-precip` / `12i-ambient` / `11-loop` / `11c-ux` / `11d-sound` 与探针零改动） | 12a 仍 >800 ⇒ 模块债仍 14 个，但台账冻结值只降：`'12a-presets.js': 1430 → 972`（G2 14 个全部在台账内且未增长）；函数债仍 63（`applyWeatherTo` 135 留 12a，12k 内最大函数 fxGates 45 行未入账） | 门仓与证据：`module-size-guard` ALL PASS（6 判据 + 8 自检）；`import-audit` PASS（87 模块）；`npm run check` PASS（87 模块）；`npx eslint .` exit 0；`sw-module-unit` 5 pass（MODULES 87 件、CACHE v84→v85）；`env-blend-unit` + `env-nature-unit` + `env-state-unit` + `sound-module-unit` + `audit-fix-unit` + `unit-pure` + `ux-pure-unit` 七文件 175 pass 0 fail。 |
| 批十三 | `src/08g-walk-cam.js`（原 08d-tour.js L19–573 共 555 行原文逐字节未改：「巡游观鱼者的闭合步行路径 + 机位飞行 / 开场运镜 / 机位表」—— `WALK_ROUTE`（33 航点环线，含 `HOOKS.walkRoute = WALK_ROUTE;` 发布）/ `WALK_PATH` 与 `buildWalkPath`（81 行，射线实测逐点高度）/ `walkPointAt` / `WALKERS` 与 `WALK_SPEED`·`WALK_TURN`·`WALK_STRIDE`·`WALK_BOB`·`WALK_SWAY` / `CAM_FLY` 单段飞行状态机 `flyTo`·`cancelCamFly`·`updateCamFly`·越墙中间点 `wallArcPoint` / `INTRO` 三段开场运镜 `introActive`·`introStart`·`introCancel`·`updateIntro`·`introMaybeAuto` 及三条 introCancel 监听器 / `VIEWPOINTS` 与 `buildViewpoints`（211 行）/ 匿名 IIFE（207 行）/ `gotoViewpoint`；头注释 9 行 + import 8 行 + 空行 1 + 原文 555 = 573 行，新文件不反向 import 08d-tour） | 拆前 `08d-tour.js` 1160 行 → 拆后 608 行（原位留门面：L5–22 注释+import 收窄+import 23 名+export 同一批 23 名；import 排在 08d 所有 import 之后 ⇒ 08g 模块体求值时点不变；留下的后半是「带字幕巡游 + ?demo=1 演示动线」587 行；调用方 `08-assemble` / `08b-figures` / `11c-ux` / `11-loop` / `12-env` / `main` 与探针零改动；`probe/_actor-sim/sim.mjs` 的 `SRC08D` 改读 `src/08g-walk-cam.js`） | 608 ≤ 800 ⇒ 模块债 14 → **13**（第九笔真正还掉）：台账删 `'08d-tour.js': 1160` 销账；函数键 `'08d-tour.js :: buildViewpoints': 211` / `'08d-tour.js :: (anon#8)': 207` 改名到 `08g-walk-cam.js`（函数体原文未动、匿名序号仍 #8）；函数债仍 63 | 门仓与证据：`module-size-guard` ALL PASS（6 判据 + 8 自检，G2 13 个 / G3 63 个全部入账且未增长）；`import-audit` PASS（88 模块）；`npm run -s check` PASS（88 模块）；`npx eslint .` exit 0；`sw-module-unit` 5 pass（MODULES 88 件、CACHE v85→v86）；`unit:core` 390 / `unit:light` 245 / `unit:actor` 17 全 pass；`gate-tags-unit` 12 pass；`ux-pure-unit` 33 pass；`gate-count-sync` / `docs-sentinel` ALL PASS。 |
| 批十四 | `src/12l-time-season.js`（原 12a-presets.js L420–636 共 217 行原文逐字节未改：「时段预设 `ENV_TIME`（晨/午/暮/夜四档）+ 季节预设 `ENV_SEASON`（春/夏/秋/冬四档）」两张纯数据表，连同两表之间的季节预设说明注释；另随表搬来只被 `ENV_TIME` 的 `dusk` 档引用一次的 `DUSK_WARM`（原 L211，一行 `?duskwarm=0` 开关 IIFE，在新文件保持私有、不导出）；头注释 7 行 + 空行 + DUSK_WARM 1 + 空行 + 原文 217 = 227 行；零 import、零函数、无顶层副作用） | 拆前 `12a-presets.js` 972 行 → 拆后 758 行（原 L1–210 保留、原 L211 处留一行说明注释、原 L212–418 保留、原位 4 行门面 `import { ENV_TIME, ENV_SEASON } from './12l-time-season.js'; export { ENV_TIME, ENV_SEASON };` 排在原 L418 之后、即 12a 全部 import 之后；依赖方向 12a → 12l 单向、无环；调用方 `12-env` / `12e-precip` / `12i-ambient` / `11-loop` / `11c-ux` / `11d-sound` 与九个只 import 12a 的探针零改动） | 758 ≤ 800 ⇒ 模块债 13 → **12**（第十笔真正还掉；批十二只把 1430 降到 972，本批把余下的两张表搬走后还清）：台账删 `'12a-presets.js': 972` 销账；函数键 `'12a-presets.js :: applyWeatherTo': 135` 仍在 12a、保留不动；新文件函数数 0，函数债仍 63 | 门仓与证据：`module-size-guard` ALL PASS（6 判据 + 8 自检，G2 12 个 / G3 63 个全部入账且未增长）；`import-audit` PASS（89 模块）；`npm run -s check` PASS（89 模块）；`npx eslint .` exit 0；`sw-module-unit` 5 pass（MODULES 89 件、CACHE v86→v87）；`unit:core` 390 / `unit:light` 245 / `unit:actor` 17 全 pass；`gate-tags-unit` 12 pass；`ux-pure-unit` 33 pass；`gate-count-sync` / `docs-sentinel` ALL PASS；`npm test` smoke `[smoke] ALL PASS（57 项）`（`outputs/_diag/smoke-after-timeseason-20261218.log`）。 |
| 批十五 | `src/01a-surface.js`（原 01-materials.js L9–412 共 404 行原文逐字节未改：「水面反射 shader / 辅助 pass 状态 / 高度雾 uniform 登记 / 季节色调登记 / 远山材质」整簇 —— `WATER_REFLECT_SHADER`（uniform 表与 GLSL）/ `waterSurface`·`setWaterSurface`·`getWaterSurface` / `auxPass`·`setAuxPass`·`getAuxPass`·`AUX_PASS_HIDDEN` / `HFOG`·`setHFogQuality` / `SEASON_TINT_REGISTRY`·`registerSeasonTint` / `makeDistantMat`（85 行）；头注释 8 行 + import 3 行（THREE；CFG, BOOT, bootMark；waterNormalTex）+ 空行 1 + 原文 404 = 416 行；不反向 import 01-materials） | 拆前 `01-materials.js` 1183 行 → 拆后 784 行（原位 L9–12 留门面：注释 + `import { …13 名… } from './01a-surface.js';` + `export { …同一批 13 名… };`，不写 `export … from`；随后保留 `export { BOOT, bootMark };` 启动计时转出；头部 00-config import 去掉只被搬走段使用的 CFG；余部主体 `_inkTex` / `LAMP_GLOW_TEX` / `MAT` 字面量 / `installSurfaceDetail` / `addWind` 风场表都在原序；调用方 `10-post` / `07-ground` / `12-env` / `main` / `index.html` 与探针零改动） | 784 ≤ 800 ⇒ 模块债 12 → **11**（第十一笔真正还掉）：台账删 `'01-materials.js': 1183` 销账；该文件搬前搬后都没有入账函数（`makeDistantMat` 85 行、`addWind` 114 行均 < 120），函数债仍 63 | 门仓与证据：`module-size-guard` ALL PASS（6 判据 + 8 自检，G2 11 个 / G3 63 个全部入账且未增长）；`import-audit` PASS（90 模块）；`mat-key-guard` ALL PASS（90 模块）；`npm run -s check` PASS（90 模块）；`npx eslint .` exit 0；`sw-module-unit` 5 pass（MODULES 90 件、CACHE v87→v88）；`audit-fix-unit` 33 pass；`unit:core` 390 / `unit:light` 245 / `unit:actor` 17 全 pass；`gate-tags-unit` 12 pass；`ux-pure-unit` 33 pass；`gate-count-sync` / `docs-sentinel` ALL PASS；`npm test` smoke `[smoke] ALL PASS（57 项）`（`outputs/_diag/smoke-after-surface-20261218.log`）。 |
| 批十六 | `src/14a-props-craft.js`（原 14-props.js L582–1130 共 549 行原文逐字节未改：「⑤ 香炉 ～ ⑩ 花街铺地」后半几何工厂整簇 —— `makeCenser` / 竹帘卷放状态机 `setBlindsRoll`·`toggleBlinds`·`blindsRolled`·`blindsRoll`·`updateBlinds` + `makeBambooBlind` / `makeStationery` / `makeHangingScroll` / `WELL_TOP_H` + `makeWell` / `BUCKET_R`·`BUCKET_H`·`BUCKET_HANDLE_H` + `makeWoodBucket` / `makeWellWindlass` / `makeFlowerLane` = 17 导出名），并随簇带走私有抖动流原 L21–25 五行（`PR = mulberry32(20261005)` 仍私有；`const jr` → `export const jr`、`const TAU3` → `export const TAU3`，留在 14-props 的 makeStoneTableSet·makeFlowerStand·makeWaterVat 经门面 import 回同一函数对象，抽取序列一位不变）；新文件 571 行 = 头注释 10 + import 5（THREE, mergeGeometries；mesh, box；MAT；groundHeight；mulberry32）+ 空行 + 抖动流 5 + 空行 + 原文 549；不反向 import 14-props | 拆前 `14-props.js` 1299 行 → 拆后 752 行（原 L582 处留 4 行门面：两行注释 + `import { …17 名… } from './14a-props-craft.js';` + `export { …同一批 17 名… };`；原 L21–25 处留两行：说明 + `import { jr, TAU3 } from './14a-props-craft.js';`；结尾沿用原样双换行 `\n\n`；调用方 08-assemble / 08b-figures / 11-loop / 16-actors / 16e-actor-defs 与探针 props-guard / censer-guard / _actor-sim/stubs/props.mjs 零改动）；台账删 `'14-props.js': 1299`（752 ≤ 800 销账），函数键 `'14-props.js :: makeStoneTableSet': 195` 留余部不动，搬出最大函数 makeFlowerLane 95 行 < 120 ⇒ 函数债仍 63；模块债 11 → 10 | 同批修门禁自身：`probe/_codeonly.mjs` 的 `topLevelDecls` 认一行多声明导出（`export const BUCKET_R = 0.095, BUCKET_H = 0.20;` 旧实现只收第一名 ⇒ import-audit 误判 BUCKET_H）；`probe/import-audit.mjs` declsOf 复用共享 topLevelDecls；`probe/codeonly-unit.mjs` +5 断言。验证：`module-size-guard` ALL PASS（G2 10 个 / G3 63 个全部入账且未增长）；`import-audit` PASS（91 模块）；`codeonly-unit` PASS；`mat-key-guard` ALL PASS（91 模块）；`npm run -s check` PASS（91 模块）；`npx eslint .` exit 0；`sw-module-unit` 5 pass（MODULES 91 件、CACHE v88→v89）；`audit-fix-unit` 33 pass；`audit-selftest` ALL PASS；`unit:core` 390 / `unit:light` 245 / `unit:actor` 17 全 pass；`gate-tags-unit` 12 pass；`ux-pure-unit` 33 pass；`gate-count-sync` / `docs-sentinel` ALL PASS；`npm test` smoke `[smoke] ALL PASS（57 项）`（`outputs/_diag/smoke-after-propscraft-20261218.log`）。 |
| 批十七 | `src/08h-aquatic-fauna.js`（原 08c-aquatic.js L40–367 共 328 行原文逐字节未改：停栖蜻蜓群 + 荷花费/泳龟/水禽预抽纯声明簇 —— `PERCH_WIND`·`PERCH_RIDE`·`PERCH_LIFT`·`perchShowOK`·`setPerchShowOK` / `perchWindOffset` / `makePerchingDragonfly` / `anchorVisible` / `pickPerchAnchor` / `anchorWorldPoint` / `updatePerchingDragonflies`（私有流 `perchRnd` 来自 08e-birds）；`lotusSpots` / `LR = mulberry32(20260922)` / `lrr` / `GLB_LOTUS_STEM_H = 1.78`；`swimTurtles` / `SWIM_TURTLE_DRAW`；`swimDucks` / `DUCK_ON` / `DUCK_KIND` / `duckRnd = mulberry32(20261006)` / `DUCK_DRAW` / `DUCK_ORBITS = [0, 6, 2, 3]`），仅给 6 个余部要用的声明补 `export ` 前缀（makePerchingDragonfly、lotusSpots、SWIM_TURTLE_DRAW、DUCK_KIND、DUCK_DRAW、DUCK_ORBITS）+ 文件尾一行 `export { LR as LOTUS_RNG, lrr as AQUATIC_LRR };`；`LR`/`lrr` 仍以原名 const 留在新模块内（通用短名若以原名导出，import-audit ②会把 01c-textures-flora 两个函数块里的同名局部 lrr 误判成外部引用）；新文件 350 行 = 头注释 12 + import 7（THREE；TAU, mulberry32；WIND；world；perchingAnchors；makeDragonfly；perchRnd, perchingDragonflies）+ 空行 + 原文 328 + 别名导出 1；不反向 import 08c-aquatic | 拆前 `08c-aquatic.js` 1084 行 → 拆后 764 行（原 L40 处留 8 行门面：6 行注释 + `import { PERCH_LIFT, perchShowOK, setPerchShowOK, updatePerchingDragonflies, GLB_LOTUS_STEM_H, swimTurtles, swimDucks, makePerchingDragonfly, lotusSpots, LOTUS_RNG as LR, AQUATIC_LRR as lrr, SWIM_TURTLE_DRAW, DUCK_KIND, DUCK_DRAW, DUCK_ORBITS } from './08h-aquatic-fauna.js';` + `export { PERCH_LIFT, perchShowOK, setPerchShowOK, updatePerchingDragonflies, GLB_LOTUS_STEM_H, swimTurtles, swimDucks };`，不写 export … from；余部原 L368–1084 共 717 行逐字节未改，单换行结尾；头 import 收敛掉余部零引用的 mulberry32 / WIND / 删 perchingAnchors 整行 / perchRnd；LR 与 lrr 是有状态闭包，门面 as 回原名 ⇒ 同一函数对象、同一份流，buildAquatic 内 lotusSpots 12 株抽样与 SWIM_TURTLE_DRAW 4×2 预抽的消耗次数与顺序一位不动；调用方 08-assemble / 11-loop / 12-env / main 与探针零改动，声源表 TERRACE_BANANAS 仍在 08c-aquatic 内原位不动）；台账删 `'08c-aquatic.js': 1084`（764 ≤ 800 销账），函数键 buildAquatic 683 / separateLilyPads 210 / (anon#12) 156 留余部不动，搬出最大函数 updatePerchingDragonflies 73 行 < 120 ⇒ 函数债仍 63；模块债 10 → 9 | 验证：`module-size-guard` ALL PASS（G2 9 个 / G3 63 个全部入账且未增长）；`import-audit` PASS（92 模块）；`npm run -s check` PASS（92 模块）；`npx eslint .` exit 0；`sw-module-unit` 5 pass（MODULES 92 件、CACHE v89→v90）；`sound-module-unit` 7 pass（含读 08c-aquatic.js 源文本断言 TERRACE_BANANAS.forEach 原位）；`codeonly-unit` 1 pass；`audit-fix-unit` 33 pass；`unit:core` 390 / `unit:light` 245 / `unit:actor` 17 全 pass；`gate-tags-unit` 12 pass；`ux-pure-unit` 33 pass；`gate-count-sync` / `docs-sentinel` ALL PASS；`npm test` smoke `[smoke] ALL PASS（57 项）`（`outputs/_diag/smoke-after-fauna-20261218.log`）。 |
| 批十八 | `src/08i-hero-stale.js`（原 08-assemble.js L493–862 共 370 行：特置立峰·云根整簇 —— `HERO_POS` 预计算块（`export let HERO_POS = null;` + 按 `POND_RADII` 岸线半径表反推落位、几个乘加不吃随机流）+ 石矶 + 主峰（`proc` 程序化 SDF / `?heroSrc=glb` 试水件）+ 两伴石 + 石根草叶 + 「云根」题名石刻 + 回填 `hero` / `stele` 近观机位；其中原 L510–862 `heroStones` 353 行函数体逐字节未改，只两行改形：原 L510 `deferBootFirst('立峰·云根', function heroStones(){` → `export function heroStones(){`、原 L862 `});` → `}`）；新文件 393 行 = 头注释 13 + import 11（THREE；TAU, CFG, mulberry32, rnd, bootMark；validateGeometry；world, camera；loadAssetOnce；makeTaihuHeroGeo, BOULDER_LEGACY；makeReedBladeGeo；POND_RADII, markUnderwater；mesh；MAT, rockNormalTex, registerWeatherRoles；VIEWPOINTS）+ 空行 + 原文 370；不反向 import 08-assemble | 拆前 `08-assemble.js` 1019 行 → 拆后 658 行（原 L493 处留 11 行门面：8 行注释 + `import { HERO_POS, heroStones } from './08i-hero-stale.js';` + `export { HERO_POS };` + `deferBootFirst('立峰·云根', heroStones);`，不写 export … from；余部原 L863–1019 共 157 行逐字节未改，另有头 import 收敛 12 名余部零引用：validateGeometry / camera / mulberry32 / rnd / CFG / 删 06e-assets 整行 / makeTaihuHeroGeo / 删 06c-organs 整行 / POND_RADII / markUnderwater / rockNormalTex / registerWeatherRoles）；`deferBootFirst` 是 `unshift` 插队登记，立峰是最后一个 `unshift` 的 ⇒ 排在最前（队序 立峰 → 花圃 → 马厩 → 柳/竹…），登记点必须留在 08-assemble 原位：若新模块顶层自行登记，ESM 先求值依赖会早于马厩 / 花圃 / 竹 的 `unshift`，队序反转；对外只转出 `HERO_POS`（原样 `export let` 同一绑定），`heroStones` 搬前不是导出名、这里只 import 回供原位一行登记；调用方（11-loop / 11f-yuanqian / main / buildViewpoints(HERO_POS)）与探针零改动；台账删 `'08-assemble.js': 1019`（658 ≤ 800 销账），函数键 `'08-assemble.js :: heroStones': 353` → `'08i-hero-stale.js :: heroStones': 353`（冻结值不变），搬出簇内其余函数 < 120 不入账 ⇒ 函数债仍 63；模块债 9 → 8 | 验证：`module-size-guard` ALL PASS（G2 8 个 / G3 63 个全部入账且未增长）；`import-audit` PASS（93 模块）；`npm run -s check` PASS（93 模块）；`npx eslint src/08-assemble.js src/08i-hero-stale.js` exit 0；`sw-module-unit` 5 pass（MODULES 93 件、CACHE v90→v91）；`audit-fix-unit` 33 pass；`unit:core` 390 / `unit:light` 245 / `unit:actor` 17 全 pass；`gate-tags-unit` 12 pass；`ux-pure-unit` 33 pass；`gate-count-sync` / `docs-sentinel` ALL PASS；`npm test` smoke `[smoke] ALL PASS（57 项）`（`outputs/_diag/smoke-after-herostale-20261218.log`）。 |

> 证据日志在 `outputs/_diag/`（本地产物，不入库）。逐帧基线与数字哨兵没有被放宽或重录。

## 谁更新这里

改 `src/` 里被台账钉住的模块或函数后：先跑 `node probe/module-size-guard.mjs`；还了债就 `--ledger` 取新值，**只调低**冻结值，再把 `node outputs/_diag/board-debt-20261217.mjs`（一次性脚本，模板见本文件标记区间）生成的两张表替换进本文件对应标记区间。门禁只认 `probe/module-size-guard.mjs` 里的台账；本文件是给人看的看板。
