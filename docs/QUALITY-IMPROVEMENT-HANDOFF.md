<!-- status: active · last-verified: 2026-12-31 · owner: Hark -->

# 画质、交互、物理逻辑与效率：评估及执行交接

> 目的：给项目维护者或其他 AI 一个可审查、可分批执行的优化路线图。这里把**已观测事实、待验证假设、已实施内容**分开；不把计划写成已完成，也不为追求帧数牺牲园林写意风格。

## 1. 结论摘要

项目功能暂时足够，不建议继续堆新功能。最值得投入的不是“加更多效果”，而是：

1. **最高优先级：移动端与复杂机位的 GPU/CPU 性能**。当前现场运行的诊断值显著高于常用起点预算；现有 QoS 能降画质，但不减少 draw calls 或几何复杂度。
2. **其次：启动等待与首个可操作时刻**。一次本地运行的 `__garden.health().boot` 记录暖机约 16.8 秒、首帧约 17.2 秒；这条记录不是跨设备基准，但足以要求重新做冷缓存、设备分层的启动 A/B。
3. **交互与移动布局整体已有基础**：首次引导、环境面板、四季/天气入口、园签、触屏相机手势都存在；仿真手机上的主要触控按钮为 46 CSS px，控制面板能打开。下一步重点是用真机验证取消/失焦/旋转/长按，不是重做一套 UI。
4. **不要给这个园林加刚体引擎**。它不是物理游戏；当前主要是相机游览、池面命中、步行与角色/车辆路线。适当的几何/射线约束比引入 Rapier 更贴合需求。应该补强的是边界、状态复位、时序与确定性测试。

## 2. 本轮现状证据与限制

### 2.1 已观测

- Browser pane 上的项目页面启动完成；`window.__garden` 存在，`health.errors` 的 loop/rejection/uncaught 均为 0；浏览器控制台 error 为空，网络 failed 请求为空。
- 375×812 仿真移动视口：画布占满视口；自动 QoS 已到 L4、AO 关闭；一轮调试读数约 **267–286 draw calls、2.45M triangles、450 geometries、134 textures**，即时 FPS 约 56–57。
- 本轮最终 `npm test` 的 smoke 基线稳定为 **355 draw calls、2,843,044 triangles、407 geometries、127 textures**（门禁上限 800 calls / 4.2M triangles）。它证明当前 smoke 场景回归基线仍在门内，不代表通用移动设备达标。
- 桌面 pane 的一次读数约 **622 draw calls、4.81M triangles**；另一轮调试读数会更高。读数随场景状态、过渡、延迟建场和附加 render pass 改变，不能把单帧数当稳态发布基线。
- 像素 cap 的同机 inspector 证据与测试摘要见 [gate-evidence/pixel-cap-20261225.md](gate-evidence/pixel-cap-20261225.md)。
- 单次本地 boot diagnostics：`暖机 16,780.6ms`、`首帧 17,159.3ms`。仓库里的历史启动 A/B 记录（见 `docs/RENDERING.md`）为另一日期/设备，不能直接与本次数据混为前后对照。
- 本轮 live canvas 仍处于欢迎/游园 UI；因此没有声称完成 active-play 视觉评分。

### 2.2 验收工具阻塞

`inspect-threejs-canvas.mjs` 首次因项目未安装 `@playwright/test` 与 `pngjs` 失败。后来临时安装与本机已缓存 Chromium 匹配的 Playwright 1.52 后成功采集桌面/移动默认启动画面；这组证据确认真实 GPU、drawing buffer 与非空画面，但不是 active-play 状态。依赖仅 no-save，未改 package/lockfile。

### 2.3 不能由当前证据推出的结论

- 上述开发预览读数不是生产构建的稳定设备基准，不足以宣称“手机掉帧已修”或设定新的 QoS 阈值。
- 视觉指标没有在完整的活动状态/指定机位集合上测量，不对 AAA/高级画质打分。
- 仿真触控事件不能替代真实 iOS/Android 的多点触控、浏览器工具栏收缩、热机温控与 GPU 驱动测试。

## 3. 值得提升的内容（按优先级）

### P0 · 建立可复现的性能验收入口（先做）

**问题**：当前渲染规模大，QoS L4 仍只能调整采样率/阴影/AO 等质量旋钮，静态几何和提交批次数不会随之下降。历史 `docs/RENDERING.md` 的数字并非当前 2026-12-25 树的稳态基线。

**任务拆分**

1. 补齐 canvas inspector 所需依赖与浏览器安装的可重复安装说明（或在 CI 提供缓存浏览器）；审视依赖是否应加入 devDependencies，避免临时手工安装。
2. 规定统一场景：生产构建、首屏已完成、等待延迟建场完成、固定天气/时令、固定机位（远景、园内中景、近景）、稳定采样 30–60 秒。
3. 收集桌面独显、桌面核显、真实中档手机各自的 calls/triangles/geometry/texture、帧时 p50/p95、DPR、QoS 档、启动总时长；记录 GPU 和软件渲染标志。
4. 把当前每帧 renderer 计数拆成主场景、阴影、AO、反射/折射/后处理贡献；确认主要瓶颈是 vertex、draw-submit、fragment 还是 CPU，再定改动。

**验收**：同一 build/state/viewport 的两次基线稳定；报告明确软件渲染与真 GPU；不以 idle/加载遮罩截图代替活动场景。

### P1 · 减少远景几何与重复提交（测量后做）

- 先 profile 近/中/远景，优先处理屏幕占比小、远距离仍提交高三角数的 GLB/场景组。
- 评估远景 LOD/低模代理、视距分层和实例化；近景主体、锦鲤/人物轮廓与园林关键构件保持当前可辨性。
- 逐项运行 layout fingerprint、场景/资产审计、近景构图与活动场景截图；不能只看 draw call 下降。
- 目标不是照搬通用预算线，而是分设备设有证据的预算；如果机位构图所需的高三角数无法削减，明确记录 trade-off。

### P1 · 缩短冷启动与降低首屏“等待感”

- 对 `warmBoot()`、延迟建场和 shader 编译分别测冷/热缓存、独显/核显、首次进场与复访。
- 区分“加载页继续动”与“用户已能有效操作”的时间；记录首个有效输入时刻。
- 先尝试把非首屏可见/低优先级材质按使用时机编译，或在不改变视觉输出宏组合的前提下分批安排；不可直接删暖机、预编译或让首个天气/机位点击承担数秒编译卡顿。
- 每次只改一个阶段；验证首帧、天气切换、反射/阴影、快速入口和重启。

### P2 · 触屏与导览互动完成度

- 真机检查 pointerdown→up/cancel/lostcapture/blur/visibility 全链，横竖屏切换与 Safari/Chrome 地址栏伸缩。
- 验证“看灯笼”、园签五个入口、季节/天气、导览、池面点击、双指缩放/平移等状态反馈和返回路径；每次状态改变后查 pageerror 与场景状态。
- 仿真移动面板主要按钮约 46px，暂未看到明显触控目标过小证据；后续重点为重叠、安全区、长按滚动冲突和真实手势，不先做视觉重构。
- 为减少运动偏好、键盘焦点、屏幕阅读器状态补一轮专项检查；不要用颜色作为唯一状态反馈。

### P2 · 物理/交互规则（不引入刚体引擎）

- 列出现有空间约束：池面世界变换与点中判定、游览相机边界/碰撞、人物走路/马车路线与避让、池塘生物活动域。
- 为每条做边界值与生命周期验证：对象被隐藏/天气切换/重启/WebGL restore 时状态是否复位；越界时是否可恢复；pointer cancel 后是否留脏状态。
- 只有出现高速度穿透、真实碰撞求解或大量相互作用刚体的需求，才评估 physics engine；目前没有该需求的证据。

### P3 · 画质专项与视觉一致性

- 用相同季节/时段/机位捕获远景构图、池面近景、堂/人物近景、雨夜高负载、手机全屏；记录评分与 renderer diagnostics。
- 评估色调/曝光/雾层压缩、主石与远香堂视觉层级、树叶/瓦片远距离闪烁、透明粒子过绘与材质一致性。
- 任何 shader/后处理改动都做真 GPU 与软件渲染差异比较；成本报告包含 draw calls、三角形、纹理与 GPU 档。
- 不因像素熵低而堆噪点/粒子；写意的留白是设计决定，不是缺陷。

## 4. 建议的执行节奏与停点

| 阶段 | 内容 | 预计 | 停点/通过条件 |
|---|---|---:|---|
| A | QA 环境与真 GPU/真机基线 | 0.5–1 天 | 生产预览、设备档位、状态/机位可重复，基线附件保存 |
| B | profile 并选 1 个性能瓶颈 | 0.5 天 | 能解释瓶颈归属；提出一项有界改动与预期指标 |
| C | 只实施一项 LOD/实例化/提交优化 | 1–2 天 | 相同场景对照，视觉不回退，性能改善可复现 |
| D | 启动分段 A/B | 0.5–1 天 | 有效可操作时刻改善，首帧/天气切换没有新增长卡顿 |
| E | 交互/空间规则真机测试 | 0.5–1 天 | 关键触控与边界场景通过，运行时错误为 0 |
| F | 视觉一致性 pass + 生产打包审查 | 1–2 天 | 完整 capture set、性能表、部署/资产/残余风险记录 |

一批只做一个行为或性能主题；跨批可在阶段间停。任何超过 2 分钟的完整浏览器门串行独占运行。

## 5. 本轮已实施与回归

- **2026-12-31 产品化推进已落地（批次一～七：零画质妥协 + 夜游灯会 + 冷启动预编 + 高档 GTAO/池水雾化月波 + 月波去斜纹/HUD 护晕/石桥细分/远河软羽化 + 暮色 HUD/拱桥古典石作/外围草皮溶雾 + 近景核心器物工艺与 P0 真 GPU 剖面）**（详见 [gate-evidence/product-quality-20261230.md](gate-evidence/product-quality-20261230.md)）：完成生产态 `dist/` 真实 GPU（Intel Iris Xe / D3D11）剖析与多批实机截图审阅。批次一/二已提交推送为 `a501fcd`，批次三/四已提交推送为 `0d01732`，批次五/六/七同支提交跟进（最新 `dist/` `buildHash 5fd65e8dda`）。批次七（逃生口 `?propcraft=legacy` / `?bridgecraft=legacy`）完成单孔拱桥双线券脸眉石、铜香炉（五叠八角座/三弯足/盖沿外镂空冲耳/S 曲盖莲座顶）、古井辘轳（斜角井台/石礅垫/双坡披檐/4 圈缠绳/左 `/` 右 `\` 八字雀替）、双壁厚唇木桶、束腰石桌/圆腹棋罐/双壁茶杯/一体白瓷茶壶（移至空茶席 `(0.18, 0.790, -0.39)` 消除手臂穿模）与双壁荷花缸精修；6/6 近景 A/B 视觉审计全 PASS、7/7 浏览器门禁（`props-guard` 6/6、`censer-guard` 9/9、`figure-foot-guard` 8/8、`walk-real-guard` PASS、`layout-fingerprint` 2/2 总指纹 `3193800378`、`gl-warning-guard` 5/5、`smoke` 57/57 `draw calls=372 / triangles=2,871,236`）及纯 node 套件（52/52，`module-size-guard` 0/0 债务）全绿。同轮采集 P0 生产态多机位真 GPU 性能剖面（`outputs/_diag/profile-prod-20261231.json`，采自 `buildHash 1950bcda57`，与 `5fd65e8dda` 零顶点差异）：`overview (high)` 帧时 `22.0ms` 中水面反射+折射占 `8.45ms`（38.4%）、阴影更新 `1.45ms`（6.6%）、后期链（含 GTAO）占 `9.45ms`（43.0%）、纯主场景 `4.10ms`；且 `desktop-high` 下 `stable` `4.2fps` vs `desktop-low` `58.0fps`（13.8× 差距），提示下轮 P1 优先排查 `high` 档带宽/过绘瓶颈。真机预算建基线指令：手机打开 `<站点>/?selftest=1&min=3` 完成采样并复制/下载报告后执行 `node probe/perf-budget.mjs --update <报告文件>`。发版前独占全量 `npm run verify`（约 90 分钟）待安排。

- **已实施的性能优化**：`00a-quality` 统一 `MAX_RENDER_PIXEL_RATIO=2` 与像素预算 cap；`02-scene.pixelRatioForTier` 基础渲染、`11j-quality` 的 AA/QOS clamp 共用。DPR3 移动模拟的 canvas buffer 由 2.33M 降到 1.04M 像素（−55.6%），两张默认启动态 inspector 截图的 entropy / edge / luminance contrast 基本不变；纯函数测试通过。代价是高 DPR 小屏不再输出 3x/4x 画布，可能略软，真实手机需再确认。
- **已实施的空间/生命周期改进**：将 `frameWork()` 的 `pageHidden` 早退移到 `stepSim(rawDt)` 前，隐藏页不再推进固定步长仿真/风钟。新增手机生命周期断言，先红复现再修；iPhone 13 / Pixel 7 模拟各自 hidden+pagehide 1.5s 内 simTime 不变，之后触控恢复正常。详细结果见 [background-sim-freeze-20261225.md](gate-evidence/background-sim-freeze-20261225.md)。
- **交互与池域验证**：`mobile-lifecycle-guard` 52/52；`koi-orbit` 9/9；`ripple-bounds` 7/7。池塘轨道扫域、涟漪池域和触屏取消/旋转/多指/恢复均未发现其他失败，因此本轮不再修改这些判定。
- **隔离门治理**：历史 14 条隔离门依据 `docs/STATUS.md` 记录的 2026-12-18 真 GPU 全量通过结果，从真值源 `probe/_quarantine.mjs` 销账；`probe/gate-tags-unit.mjs` 现在允许清单为空，但要求 STATUS 明确记录全量通过依据。没有改任何门判据/阈值；历史 CI 红表现保留。
- **已通过**：`npm run check`；`npm run -s unit`（core 391 / light 245 / actor 17；像素 helper 新增单测 1 项）；`npm run -s audit`；`node probe/gate-count-sync.mjs`；`node probe/docs-sentinel.mjs`；`node probe/verify-all.mjs --kind=node`（ALL GATES PASS）；本机缓存 Chromium 上 `npm test` smoke 57 项 ALL PASS；`npm run build:prod` 成功（135 模块）。后台冻结修复后另跑：`mobile-lifecycle-guard` 52/52、`koi-orbit` 9/9、`ripple-bounds` 7/7。
- **已打包**：`outputs/_diag/suzhou-garden-quality-review-20261225.zip`；排除 `.git`、`node_modules`、`dist`、`outputs/`、`.claude/`、`.env*`、临时 `results-w.json` 与 `package-lock.json`。包包含源码、探针、资产、文档与本 handoff；`dist/` 可用 `npm run build:prod` 重新生成。
- **尚未做**：完整真 GPU `npm run verify`；真实手机测试；active-play inspector 指定状态截图。项目当前没有 `__THREE_GAME_TEST_HOOKS__` capture contract；默认启动/暖机截图不冒充活动游园状态。

### 5.1 · 2026-12-25/26 五张观感截图修复与视觉复核边界

- **图二（花圃裸杆）**：蜀葵/玉簪的草本 spike 茎接入 `uGrow`，且 **只随花头 `head` 显隐**——玉簪叶季（4~10 月）长于花期（7 中~8 下），若跟随 `leaf`，非花期会有整季空杆；常驻灌木枝仍保留。`flower-perch-guard` 7/7、`season-demo-guard` 23/23 通过。
- **图一（花串悬空 / 铺地穿模）**：`flower-perch-guard` 测得蜀葵花串与花茎间距中位 0.023m、最远 0.031m；书带草落在台前花街铺地（半径 1.0m + 0.16m 边距）内的实例在生成阶段剔除，避免草叶穿进卵石铺地。根因与数据修正已落，但原报错机位的像素截图仍未复验。
- **图三（石窗框静态闪烁）**：花圃南缘洞门两侧的砖细窗套原为四条独立矩形砖条，四角完全共面重叠形成 z-fighting；已改为带方孔的整体 `ExtrudeGeometry`，内沿向内收 1.2cm 遮住墙洞切面，棂条按 2.5mm 级差前后错层。预览低档近观静态窗口不再出现斜纹，但原机位（高画质/动态静止）仍须真 GPU 画面复验。
- **图四（主厅无雪）**：`MAT.roofHall` 补入 `SNOW_COVER_MATS` 与 `WET_MATS`。浏览器预览冬季“银装素裹”下已目视确认远香堂主厅屋面连续覆雪；同次页面 console error 与 failed network request 均为 0。该截图是默认机位，不代表完整活动状态验收。
- **图五（瀑布矩形暗框）**：原 farFall 底雾带 `mw` 高斯在卡左右边缘仍有残留；2026-12-25 已加 `x=0→0.14` / `x=0.86→1` 卡边淡出。2026-12-26 预览对照确认雾带尾已消失，但瀑布卡/远峰半透明叠加与指定机位仍需真 GPU 复核，未声称完全定案。
- 预览中已核对：冬季主厅覆雪、花圃夏季玉簪无花时茎隐藏（`fg_hosta_twig` `uGrow=0.001`/不可见）、书带草与铺地中心无交叠、窗框近景无共面斜纹。控制台脚本错误与失败请求为 0；期间一次临时 shader 调试引入了 `vn` 未定义错误，已 reload 清除，非产品代码。
- 审查 ZIP 必须在上述改动与本节落地后重打；不提交、不推送。

## 6. 给接手 AI 的审查清单

1. 先读本 handoff、`docs/STATUS.md`、`docs/RENDERING.md` 与 `AGENTS.md`；按项目开工契约确认远端/基线。
2. 复核 `probe/_quarantine.mjs` 清空的依据与 `gate-tags-unit` 的空清单分支，不恢复隔离，不放宽判据。
3. 第一份产品性能 PR 必须附 production active-state 的同条件 before/after JSON 与截图；软件渲染 FPS 不作为真 GPU 证据。
4. 查清为什么 live counters 对比旧 `docs/RENDERING.md` 基线差异明显，再决定是状态/额外 render pass、延迟建场、设备差异还是产品回归；不要凭单次快照删对象。
5. 变更实体/空间逻辑时保留确定性 RNG、原有 probe 语义与池塘/路线边界；不新增刚体引擎，除非需求变化。
6. 不提交、推送或发布，除非用户明确授权；归档/压缩包要排除 `.git`、`node_modules`、本地产物和临时用户文件。
