<!-- status: archived · last-verified: 2026-12-17 · owner: Hark -->

# 质量体检 2026-11-29（hark/polish4 · B1）

基线 `0b36e40`（origin/master 43dd4f4 + polish3 8 个 + polish4 9 个提交）。
方法：只读热点（11-loop、12-env / 12a、02-scene、05 / 09、06b、12b、16-actors、11a-walk、00a-quality、13-preload、2b-wind、08e、15c）+ 纯 node 数值扫描。
**未跑任何浏览器门**，所有"画面"结论都来自源码与纯函数，标「需人眼」的条目必须在真 GPU 上看。

数值扫描脚本：`outputs/_diag/env-sweep-2026-11-29.mjs`（gitignore，`node outputs/_diag/env-sweep-2026-11-29.mjs`）。
它走与运行时同一条链 `baseParamsAt → composeEnv`，4 季 × 合法天气（共 29 组）× 0–24h（3 分钟步）。

## 一、统计

| 方向 | P0 | P1 | P2 | P3 | 合计 |
|---|---:|---:|---:|---:|---:|
| 画质 Q | 0 | 0 | 2 | 3 | 5 |
| 逻辑 L | 0 | 1 | 2 | 2 | 5 |
| 动画 / 现实感 A | 0 | 1 | 1 | 3 | 5 |
| 执行效率 E | 0 | 0 | 2 | 3 | 5 |
| 工程（门禁 / CI / 可观测） G | 0 | 2 | 1 | 0 | 3 |
| **合计** | **0** | **4** | **8** | **11** | **23** |

修复状态见各条"状态"列，汇总在文末第四节。没有发现 P0（会崩溃、白屏、数据丢失的问题）。前几轮审查（REVIEW-2026-11-27 B01–B11、polish3 / polish4）已把启动兜底、上下文恢复、分享解析、静态服务器边界收得很紧。

## 二、条目

格式：编号 / 方向 / 优先级 — 标题。依次写证据（文件:行）、修法、验收、状态。

### 画质

**Q-01 / 画质 / P2：闪电与烟花各写一套"灯 + 曝光"，互斥只靠"两者不会同时出现"这个假设**
- 证据：`src/12b-sky.js:320-330`（闪电写 sun / amb / hemi / toneMappingExposure）、`src/12b-sky.js:728-735`（烟花写同一组）；互斥只靠 `src/12-env.js:1084`（开烟花时把降水天气改回晴）。
- 风险：以后再加第三种"天上事件"，或者有 API / 分享链接绕过 1084 行，两段会互相踩：后写的一方赢，收尾时只 reapply 一次。
- 修法：把"灯光乘子"收成一个仲裁器，`max(f_ln, f_fw)` 各自贡献乘子，统一写一次。
- 验收：thunder-guard 与 fireworks-guard 同绿；新单测验证两者同时 f>0 时乘子取较大值。
- 状态：**已修**（f2f4d2d：`combineSkyLightBoost` 统一仲裁，闪电 × 烟花共享乘子；`audit-fix-unit` 守护）。2026-12-02 补记状态。

**Q-02 / 画质 / P2：S 弯茎的法线没有随弯折修正，截面也不随切线倾斜**（承接 polish4 第六节）
- 证据：`dc78a4c` 着色器只改 `transformed.xz`，`objectNormal` 没动。
- 风险：侧光下茎可能"发平"，倾角 ≤18°。
- 修法：按 aLat 的导数补法线。
- 验收：近看 5 处莲蓬，与 `?instancing=0` 对比。**需人眼**。
- 状态：**已修，待人眼**（f2f4d2d：`aLatSlope` 纵向导数 + beginnormal 处按剪切逆转置修正法线）。侧光近看 5 处莲蓬仍需人眼验收。2026-12-02 补记状态。

**Q-03 / 画质 / P3：曝光与色调连续性（已核，无问题）**
- 证据：数值扫描 29 组 × 481 点，相邻 3 分钟曝光的相对跳变最大 1.0%（春 18.5h），全部组合 ≤1%。
- 曝光范围：雷雨 0.68–0.78，其余 0.90–1.16，没有越界。日出日落时刻合理：夏 5:06 / 19:03，冬 7:00 / 17:18。
- 状态：无需修。env-blend-unit 已锁连续性。

**Q-04 / 画质 / P3：layout-fingerprint 基线未按 S 弯茎重录**
- 证据：HANDOFF polish4 第六节。
- 风险：z-fighting / 布局漂移的指纹门在本机跑会红，属于预期内。
- 修法：本机按惯例重录基线。
- 状态：留本机（需浏览器）。

**Q-05 / 画质 / P3：阴影与反射（已核）**
- 证据：`src/09-lights.js:353-358`，near 1、far 190、bias −0.0009、normalBias 0.035。
- 闪电几何每次劈都换新，旧的已 dispose（`src/12b-sky.js:191`）。没找到运行期 RT / 材质泄漏，后期 RT 都是模块级单例。
- 状态：无需修。

### 逻辑

**L-01 / 逻辑 / P1：`?cdn=` 接受任意字符串当资产基址**
- 证据：`src/13-preload.js:59-66` 原样读 URL 参数与 localStorage，trim 后就用。`assetUrl` 直接拼前缀。
- 风险：一条分享链接就能把全部 GLB / 音频请求导到任意第三方，包括 `javascript:`、`data:`、协议相对 `//host`、带凭据的 `https://u:p@host`。后果是访客 IP 外泄给第三方，模型内容也可能被替换。
- 修法：新增纯函数 `sanitizeCdnBase()`：只认绝对 `https:`（本机调试另认 `http://localhost` 与 `http://127.0.0.1`）、不带凭据、不带 query 和 hash；不合法就当空（纯本地）。逃生口 `?cdnraw=1` 回旧行为。
- 验收：新单测 `probe/cdn-base-unit.mjs` 覆盖正例与负例；合法基址的拼接逐字节不变。
- 状态：**已修**。

**L-02 / 逻辑 / P2：分享 hash 能直接落到隐藏天气，以及季节互斥没约束的组合**
- 证据：`src/11c-ux.js:113` 的 `VIEW_OPTS.weathers = Object.keys(ENV_WEATHER)` 含 hidden 的 thunder / overcast；`src/12a-presets.js:208-216` 没约束 thunder。
- 风险：`#s=winter&w=thunder` 会得到"冬季电闪雷鸣"，与 2026-10-06"冬季禁用暴雨"的口径自相矛盾（见 A-02）。
- 修法：见 A-02。
- 状态：**已修**（随 A-02）。

**L-03 / 逻辑 / P2：生产模式下 `__garden` 只读快照里没有健康 / 性能数据**
- 证据：`src/11-loop.js:2142-2155` 只有 version / bootDone / loopErrors。
- 风险：用户报"卡、黑、闪退"时无从取证。
- 修法：见 B3 的 `__garden.health()`。
- 状态：**已修**（B3）。

**L-04 / 逻辑 / P3：`perfFlags` 用正则取值且不解码**
- 证据：`src/00a-quality.js:107`。与 B07 的"按参数名和值精确解析"口径不一致，`?warm=%70ar` 不生效。
- 修法：改用 URLSearchParams。
- 状态：**已修**（2026-12-02：改用 URLSearchParams，值按 URL 规则解码、片段不参与、重复参数取第一个；`unit-pure` 加 4 条断言）。

**L-05 / 逻辑 / P3：循环外的未捕获错误不计数**
- 证据：`src/11-loop.js:773-784` 只记 frameWork 内的错误；事件回调与 Promise rejection 不进任何账本（index.html 的经典脚本只管启动期）。
- 修法：B3 的 health 钩子注册 `error` / `unhandledrejection` 计数（只计数，不改原行为）。
- 状态：**已修**（B3）。

### 动画合理性与现实感

**A-01 / 现实感 / P1：镜前雨丝的倾斜方向用的是世界风向的 x 分量，不随镜头朝向变化**
- 证据：`src/2b-wind.js:48` 中 `uWindVec = (sin θ, −cos θ)` 是世界 XZ 的"风推方向"；`src/11-loop.js:1308-1311` 原样传进 `lensWeather.update`；`src/06b-atmos.js:372-373, 397` 把 `uWind.x` 当**屏幕 x** 用（雨丝漂移与倾角）。
- 风险：镜头转 180° 后，雨往左斜，树叶却往右倒，方向相反。风沿视线方向吹时，雨本该接近竖直，结果仍然满斜。
- 修法：纯函数 `lensWindScreen(windXZ, camRightXZ, out)` 把世界风投到相机右向量上（屏幕 x = dot(wind, right)），模长不变。逃生口 `?rainwind=0` 回旧行为。
- 验收：新单测：正对风、背对风、侧对风三种朝向下符号与大小正确；`?rainwind=0` 返回原值。**需人眼**：雨天转一圈视角，雨丝倾向与树冠倒向一致。
- 状态：**已修**。

**A-02 / 现实感 / P2：冬季可以出现"电闪雷鸣"**
- 证据：`src/12a-presets.js:214` 冬季已禁狂风暴雨（理由："冬天下暴雨是伪命题"），但 hidden 的 thunder 没有规则；扫描结果里出现了 `winter/thunder`。
- 修法：WEATHER_RULES 加 `thunder: s => s === 'winter' ? '冬季请用「银装素裹」' : null`，走同一套 enforceWeather 降级。逃生口 `?wxrule=legacy` 去掉这条新规则。
- 验收：单测断言冬季 thunder 不合法、其它季节合法；`?wxrule=legacy` 回到合法。
- 状态：**已修**。

**A-03 / 现实感 / P3：马匹速度偏慢**
- 证据：`src/15c-horse-life.js:111-112`，walk 0.78 m/s、trot 1.85 m/s。真实马匹 walk 约 1.5–1.8 m/s，trot 约 3.5–4.5 m/s。
- 步频（speed / stride ≈ 1.04 Hz）合乎常理，读作"小马 / 牵行慢步"。
- 风险：改了会动人物重播基线（硬规则禁止重标）。
- 状态：不修，记录。

**A-04 / 现实感 / P3：大雁东西向横穿，速度 6 m/s**
- 证据：`src/08e-birds.js` 的 GOOSE 航线与速度。真实雁阵南北迁徙，速度约 15–20 m/s。这是为构图（横穿画面）做的艺术取舍。
- 2026-12 P2–P3 补修：保留横穿艺术取舍，但修了季节切换行为——`GOOSE_TURN_SECONDS` + `createGooseDirectionState/stepGooseDirection` 让春↔秋切换时速度连续过零、朝向平滑插值（不再一帧翻向）；`12-env` 仍按季节写 `GOOSE.dirSign`，恶劣天气落地显隐保持原判据。
- 验收：`probe/geese-transition-unit.mjs` 覆盖连续转向、过零、途中重定向、非法方向归一。
- 状态：**已修（方向/显隐过渡）**；横穿航线/速度取舍仍保留记录。

**A-05 / 现实感 / P3：日高与影长（已核）**
- 苏州约北纬 31.3°，夏至正午理论日高 82.1°，扫描得 81.0°（夏季代表日）。影长由真实太阳方向驱动，与日高一致。
- 状态：无需修。

### 执行效率

**E-01 / 效率 / P2：没有帧时间分布**
- 证据：`src/11-loop.js:1444-1449`，0.5 秒平均 fps 只喂 QOS。
- 风险：p95 卡顿（GC、着色器编译、长任务）在平均 fps 里看不见。
- 修法：B3 health 环形缓冲记 rawDt，按需算 p50 / p95，零 DOM、零分配（预分配 Float32Array）。
- 状态：**已修**（B3）。

**E-02 / 效率 / P2：CI 每次 push 都跑软渲染 smoke（约 15–40 分钟）**
- 证据：`.github/workflows/ci.yml`。慢、脆，而且挡在纯 node 门前面。
- 修法：B3 把浏览器门改成手动或打标签触发；2026-12 P2–P3 进一步把纯 Node verify 门设为严格模式（`VERIFY_STRICT: '1'`），CI/release 不允许 FLAKY 重跑误绿。
- 验收：`probe/release-unit.mjs` 锁定 CI/release workflow 含 `VERIFY_STRICT`。
- 状态：**已修**（B3 + 严格 FLAKY）。

**E-03 / 效率 / P3：闪电每次劈分配若干 Vector3**
- 证据：`src/12b-sky.js:82` 的 `skyAt` 每次 new Vector3。按事件分配，每次劈几十个，不是每帧。
- 状态：不修。

**E-04 / 效率 / P3：装配期 getWorldPosition(new Vector3)**
- 证据：`src/08c-aquatic.js:687`，只在启动时跑一次。
- 状态：不修。

**E-05 / 效率 / P3：import-audit 约 70 秒，是最慢的 node 门**
- 修法：可按 mtime 缓存。CI 里能接受。
- 状态：2026-12-02 已修。CPU 剖析显示 84s 花在 `codeOnly` 对同一源码的重复涂白；改为按源码全文记忆化（纯函数，输出逐字节相同，实测新旧输出 cmp 一致），97s → 8s。

### 工程

**G-01 / 工程 / P1：CI 不跑 `npm run unit`、eslint、gate-count-sync、draw-estimate、manifest，也不跑生产构建**
- 证据：`.github/workflows/ci.yml:43-117`。static job 只跑 check + audit，node-gates 只跑 7 道。
- 修法：B3 重写 CI。
- 状态：**已修**（B3）。

**G-02 / 工程 / P1：没有 CHANGELOG，版本号停在 1.0.0**
- 证据：`package.json:3`。
- 修法：B3 加 CHANGELOG.md，版本升到 1.1.0。
- 状态：**已修**（B3）。

**G-03 / 工程 / P2：真机与真 GPU 验收全靠人工**
- 证据：MOBILE-DEVICE-CHECKLIST、context-restore-guard、mobile-lifecycle-guard 都没跑过。
- 状态：留本机 / 真机（见 HANDOFF"距工业级还差什么"）。

## 三、初步工业级标准（可核对清单）

勾选状态截至本分支顶端。[x] 已满足，[ ] 未满足，[~] 部分满足。

**门禁**
- [x] 纯 node 门一键全跑：eslint / unit（三组）/ check / import-audit / gate-count-sync / preload-manifest-sync / draw-estimate --check / gen-module-manifest --check。
- [x] 新单测必须登记（unit-inventory-unit），门数与文档同步（gate-count-sync）。
- [~] 浏览器门有 verify-all 全量和 quick 两档，但本分支新增的两道门阈值还没校准。
- [x] 改变默认画面或行为的修复都有 URL 逃生口。

**CI**
- [x] PR / push 自动跑全部纯 node 门 + `npm run build:prod` + build-prod-unit。
- [x] 浏览器门是可选 job（手动触发或 PR 打 `browser-gates` 标签），复用 verify-all quick 集。
- [ ] CI 通过是合并的必要条件（需仓库设置 branch protection，属于人工操作）。

**性能预算**
- [x] draw-estimate 台账锁 draw call 数（`--check`）。
- [x] QOS 自适应降档 + 像素预算（pixelBudget）。
- [~] 帧时间 p50 / p95 可读（health），但没有自动化的预算门（需真 GPU 定基线）。
- [ ] 真机长时间（≥10 分钟）发热 / 帧时间曲线。

**恢复能力**
- [x] 启动兜底（经典脚本错误卡 + 120 秒看门狗）。
- [x] 循环单帧兜错（loopErrors）。
- [x] WebGL 上下文丢失与恢复协调者（ctxrestore）。
- [x] 移动端生命周期兜底（lifecycle）。
- [ ] 上下文恢复与生命周期两道门在真机上跑过。

**构建发布**
- [x] `npm run build:prod` 产出 dist，build-prod-unit 锁定行为。
- [x] 语义化版本 + CHANGELOG。
- [ ] 发布流水线（打 tag → 构建 → 部署 Pages）没有自动化。

**可观测性**
- [x] `__garden.health()`：启动分段、帧时间 p50 / p95、长任务、上下文丢失 / 恢复、未捕获错误。
- [x] 默认零网络上报；`?health=log` 打到控制台。
- [ ] 远程汇总（需要隐私政策和用户同意，有意不做）。

**文档**
- [x] 每批 HANDOFF + 本审计 + MOBILE-DEVICE-CHECKLIST + CLAUDE.md 常驻约定。
- [x] CHANGELOG.md。

## 四、修复汇总

- 2026-12-02 补记：Q-01、Q-02 已在 f2f4d2d 落地（Q-02 待人眼）；L-04 本日修复。剩余不修 / 留本机：Q-04、A-03、A-04（航线/速度）、E-03、E-04、E-05、G-03。

- 已修 10 条：L-01、L-02、L-03、L-05、A-01、A-02、E-01、E-02、G-01、G-02（L-02 随 A-02 一并修）。具体提交见 HANDOFF polish4 第七节。
- 2026-12 P2–P3 追加：A-04 大雁季节切换方向/显隐过渡（GOOSE_TURN_SECONDS/dirState + probe/geese-transition-unit.mjs）；E-02 补强 CI/release VERIFY_STRICT 严格 FLAKY；连廊落地/青石铺面/柱脚支撑（src/04-buildings.js + probe/corridor-support-unit.mjs）；雪霁与 season-doy 状态一致性（
esolveSeasonDoy/seasonMaterialTargets + probe/env-state-unit.mjs + probe/env-nature-unit.mjs 覆盖）；巡游驻留/随机标签门控（probe/tour-guard.mjs/probe/random-guard.mjs/probe/gate-coverage-unit.mjs）。角色送客流程与雪霁访客门控保持既有契约，由 probe/visit-edge-unit.mjs 回归守护。
- 不修或留本机 13 条：Q-01、Q-02、Q-04、L-04、A-03、A-04（横穿航线/速度取舍）、E-03、E-04、E-05、G-03，加已核无问题的 Q-03、Q-05、A-05。
- 需人眼：A-01（雨丝倾向）、Q-02（S 弯茎侧光）。A-02 是规则改动，不需要看画面，只需确认冬季的"电闪雷鸣"分享链接会降级成晴。
