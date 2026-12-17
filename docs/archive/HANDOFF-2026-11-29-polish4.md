<!-- status: archived · last-verified: 2026-12-17 · owner: Hark -->

# HANDOFF 2026-11-29 · hark/polish4（探针服务器迁完 · 移动端生命周期 · 莲蓬 S 弯茎实例化 · 泳龟/鸭降频）

基于 hark/polish3 顶端 `ca7a699`，本分支 9 个提交（含本文件）。全程只跑纯 node 门；**浏览器门一道都没跑**，见第四节。

## 一、提交清单

| 提交 | 说明 |
|---|---|
| `5aef508` | 探针静态服务器迁移第二批：`_static-inventory` 加 PLAIN / NATIVE / INFRA 三类，`static-migrate-unit` 加"分类表与 probe/*.mjs 一一对应"、PLAIN 形状校验、禁 route/offline/SW；迁 31 个 `_` 前缀诊断脚本。 |
| `7b3fd54` | 迁移第三批：44 个门与工具探针（aa-progressive-guard … panel-icons-guard）。 |
| `52231ce` | 迁移第四批：余下 43 个（peach-form-guard … zfight-scan），PLAIN 清空；此后自建 `http.createServer` 只许 PWA / FAULT / DEV。 |
| `cf253c1` | 移动端生命周期兜底（`?lifecycle=0` 关）：画布外抬起、pagehide、地址栏 resize 不打断摇杆、水面按下态多指 / cancel、QOS 锁 pagehide、面板 pressing 遇 cancel 清。 |
| `d186488` | 新浏览器门 `probe/mobile-lifecycle-guard.mjs`（iPhone 13 / Pixel 7 模拟，**只写未跑**），登记 verify-all（119 道）。 |
| `1e7438e` | `docs/MOBILE-DEVICE-CHECKLIST.md` 真机矩阵手工核对表。 |
| `dc78a4c` | 莲蓬 S 弯茎实例化：5 根 TubeGeometry → 1 个 InstancedMesh（单位 S 曲线 + 顶点着色器横向弯折），`?instancing=0` 回旧路径；draw-estimate 台账 +4。 |
| `7244027` | 泳龟 / 鸭并入视锥外 / 远处降频（攒 dt），泳龟留尾迹那帧强制轮到；`?animlod=0` 关。 |
| （本提交） | 本交接文档。 |

## 二、新开关与行为

- `?lifecycle=0`（新）：关掉 cf253c1 的全部生命周期兜底，逐位回 2026-11-28 接线。只认 `0`。单例 `00c-ux LIFECYCLE`。
  - 缺省（开）时：
    - 步行：窗口捕获阶段 pointerup / pointercancel 也释放摇杆与转头（手指拖出画布再抬起）；pagehide 释放按键与手指；resize 只在方向翻转 / 宽度变 >2px / 高度变 >30% 时释放（`viewportResetNeeded`），orientationchange 仍无条件释放。
    - 水面点按 / 划水（`createTapTracker`）：记 pointerId；第二根手指按下即作废（捏合不再误判点按投石 + 撒饵）；抬起与划水只认同一根；pointercancel / blur / 切后台 / pagehide 清。
    - QOS 指针锁 pagehide 释放；环境面板 `pressing` 遇 pointercancel 清。
- `?instancing=0`（既有）：现在也让莲蓬 S 弯茎回逐根 TubeGeometry，且 MAT.lotusStem 不注入弯折、program 缓存键不变。
- `?animlod=0`（既有）：现在也让泳龟 / 鸭逐帧全更新（step ≡ dt）。

## 三、实现要点（"为什么"在代码注释里，这里只列会踩的点）

- S 弯茎：`instanceMatrix` = 平移 (x, 水面−0.1, z)·纵向缩放 h+0.1；实例属性 `aStemOff=(bend,lean)`、逐顶点 `aLat`；`transformed.xz += aStemOff*aLat` 插在风摆之前。
  - MAT.lotusStem 缓存键 `wind|v2` → `wind|v2|sstem`（风材质共用 `wind|v2`，不改会共用 program）；`defaultAttributeValues` 给两属性 0，同材质的荷花杆 / 萼 / 伴生梗实例网格不受影响。
  - 阴影用注入同一弯折的 `customDepthMaterial`（MeshDepthMaterial 缺省打包，与 r184 阴影图默认一致）。
  - 与旧版的差异：中心线最大偏差约 4mm（单测锁 < 6mm）；截面保持水平圆（旧版垂直切线，宽度差 ≤5%）；风摆相位按实例锚点（旧版逐顶点）；GTAO 覆盖材质下 AO 仍是直杆；InstancedMesh 的射线检测按直杆（无人对 podStem 做射线）。
  - 着色器离线编译：`outputs/_diag/sstem-glsl-2026-11-29.mjs`（gitignore，需 `glslangValidator`，`GLSLANG=/usr/bin/glslangValidator node …`）——standard+风摆+弯折（实例 / 非实例）与 depth+弯折均 PASS，负例（属性类型改错）会报错。
- 泳龟 / 鸭降频：同 363706a / b52315e 的 `animLodCheck`，相位错开（龟 ti+1、鸭 di+3）。尾迹涟漪判据每帧照算，到点那帧 `force` 轮到 ⇒ 涟漪时刻与位置不变。src 内无别处读龟 / 鸭位置（已 grep 复核）。
- 迁移：`makeStaticServer(ROOT, MIME, { mimeMode: 'exact'[, notFoundBody] })`，MIME 表 / 404 正文 / listen 方式原样（listenEphemeral 或原 listen），唯一有意差异是非法路径（坏编码 400、越界 403）。`probe/_attic/` 4 个归档脚本不在范围、未动。

## 四、本机浏览器门（独占跑，本批一道都没跑）

    # 0. 纯 node 门（本批已绿，复核用）
    npx eslint . && npm run unit && npm run check && node probe/import-audit.mjs && node probe/gate-count-sync.mjs && node probe/preload-manifest-sync.mjs && node probe/draw-estimate.mjs --check && node tools/gen-module-manifest.mjs --check

    # 1. 新门：移动端生命周期（从未跑过，阈值可能需要校准；先单跑看数）
    node probe/mobile-lifecycle-guard.mjs
    #    对照：临时把门里 base 加上 &lifecycle=0，④（地址栏）应变红 —— 证明门有牙

    # 2. 本批迁到公共 harness、且在 verify-all 里的 65 道门（验证迁移不改行为）
    node probe/verify-all.mjs --gates=aa-progressive-guard,afterrain-guard,birds-guard,camera-reach-guard,far-tree-guard,festival-guard,festival-lanterns-guard,figure-audit,figure-foot-guard,fireworks-guard,gtao-halfres,guide-guard,hill-guard,horse-motion-guard,indoor-precip-guard,intro-guard,koi-behavior-guard,koi-feed,koi-orbit,koi-ripple-guard,lamp-guard,lampvol-guard,layout-fingerprint,legibility-guard,lion-guard,macaw-guard,macaw-wing-guard,meteor-guard,mist-guard,mobile-panel-guard,nearview-clarity-guard,night-sky-guard,pageerror-guard,panel-icons-guard,peach-form-guard,peach-guard,perch-dragonfly,plum-guard,postcard-guard,postrain-guard,props-guard,random-guard,reel-guard,reflect-adaptive,refract-coverage,refract-guard,ripple-bounds,season-demo-guard,shader-guard,shadow-bake-guard,shadow-cover,sky-layer-guard,sound-guard,stele-legibility,stone-audit,thunder-guard,touch-target-guard,tour-guard,turtle-wake-guard,viewpoint-visibility,visit-carriage-guard,volumetric-fog-guard,weather-coverage,wind-audit,wisteria-color
    #    其余 53 个已迁的是一次性诊断 / 出图脚本（不进 verify-all）：抽跑 2~3 个能起服务、能开园即可，例如
    node probe/gpu-tag.mjs ; node probe/boot-diag.mjs

    # 3. 输入改动相关（cf253c1）
    node probe/verify-all.mjs --gates=walk-guard,walk-real-guard,touch-target-guard,mobile-panel-guard,pageerror-guard,runtime-edge-guard
    node probe/smoke.mjs

    # 4. S 弯茎 / 降频相关（dc78a4c、7244027）
    node probe/verify-all.mjs --gates=shader-guard,refract-coverage,layout-fingerprint,duck-guard,turtle-wake-guard,koi-ripple-guard,gl-warning-guard
    #    layout-fingerprint：S 弯茎新增一行 InstancedMesh（#3e7a34|5|BufferGeometry），基线需要按惯例重录；
    #    重录后再跑 node probe/draw-estimate.mjs --check（会改为按实录行锁"恰为 5 实例"）
    #    drawStats 对照：?instancing=0 与缺省各开一次，读 __garden.drawStats()，主 pass 应少 4、阴影 pass 少 4
    node probe/perf-ab.mjs --variants=instancing0,animlod0

## 五、人眼验收

1. **S 弯茎**（最要紧）：岸边与水上近看 5 处莲蓬——茎的 S 弯、粗细、与莲房头的衔接是否与 `?instancing=0` 接近；茎的**影子**是否也是弯的；风大时茎随风摆、不抖、不断；春秋（莲蓬隐藏季）茎与头一起消失；从水面望下去水下那截仍可见（折射层）。
2. 同材质的荷花杆 / 萼 / 伴生花梗 / 蕾梗**没有**被意外弯折（`defaultAttributeValues` 给 0 的前提在真 GPU 上要眼见为实）。
3. 泳龟 / 鸭：转开视角再转回、拉远拉近时游动连续，不跳位；泳龟尾迹涟漪仍按节奏出现在龟身处。
4. 移动端：按 `docs/MOBILE-DEVICE-CHECKLIST.md` 第 3 节 L1–L10 在真机上 A / B 组对照；重点 L5（地址栏收放不再打断摇杆）、L7（拖出画布抬起即停）、L8（水面捏合不再误投石）。

## 六、未做 / 留待

- 全部浏览器门未跑；`mobile-lifecycle-guard` 与 `context-restore-guard`（上一批）阈值都未校准。
- 移动真机矩阵未跑（核对表已备）。
- layout-fingerprint 基线未重录（需浏览器）；draw-estimate 里 S 弯茎按源码常量预计 5→1。
- S 弯茎的截面未随切线倾斜、法线未随弯折修正（倾角 ≤18°，判断为不可辨；若人眼觉得侧光下发平，可在着色器里按 aLat 导数补法线）。
- `outputs/_diag/sstem-glsl-2026-11-29.mjs` 依赖本机 glslangValidator，未做成常驻门（若要常驻，可改造成"有 glslangValidator 才跑、否则 SKIP"的 node 门）。
- `probe/_attic/` 下 4 个归档脚本仍自建服务器（不进任何门禁，未纳入分类表）。

---

# 追加 · B1–B3（质量体检 / 修复 / 工程化，2026-11-29 下半）

基于本文件上半部分的 `0b36e40`，再加 8 个提交（含本次追加）。本分支相对 origin/master `43dd4f4` 共 **25 个提交**：polish3 8 个 + polish4 17 个。版本 **1.1.0**。
全程只跑纯 node 门，**浏览器门一道都没跑**。

## 七、提交清单（B1–B3）

| 提交 | 审计编号 | 说明 |
|---|---|---|
| `f2c65bb` | B1 | `docs/QUALITY-AUDIT-2026-11-29.md`：23 条（P0 0 / P1 4 / P2 8 / P3 11），附"初步工业级"核对清单。 |
| `9b2a373` | A-01 | 镜前雨丝按屏幕风倾斜：世界风投到相机右向量。`?rainwind=0` 回旧。新单测 `probe/audit-fix-unit.mjs`。 |
| `77eb62c` | L-01 | CDN 基址白名单（https，本机另认 localhost；不带凭据、query、hash）。`?cdnraw=1` 回旧。README 同步。 |
| `b1d1101` | A-02 / L-02 | 冬季「电闪雷鸣」进互斥矩阵。`?wxrule=legacy` 回旧。env-blend 组合下限 29 → 28。 |
| `040931d` | L-03 / L-05 / E-01 | `__garden.health()` 运行时健康摘要，零网络，`?health=log`。新单测 `probe/health-unit.mjs`。 |
| `17ded73` | G-01 / E-02 | CI 重写：纯 node 门 + build:prod 必跑，浏览器门可选。 |
| `88cd090` | G-02 | CHANGELOG.md；版本 1.0.0 → 1.1.0。 |
| （本提交） | — | 本节交接。 |

verify-all：SUITES 119 → **121**，QUICK 35 → **37**，探针 .mjs 197 个；README 计数已同步（gate-count-sync 绿）。

## 八、新开关

| 开关 | 缺省 | 作用 |
|---|---|---|
| `?rainwind=0` | 开 | 镜前雨雪回到"世界风 x 直接当屏幕 x"的旧算法。只认 `0`。 |
| `?cdnraw=1` | 关 | CDN 基址回到"只 trim、不校验"的旧行为。只认 `1`。 |
| `?wxrule=legacy` | 关 | 去掉"冬季禁电闪雷鸣"这条新互斥规则。 |
| `?health=log` | 关 | 每 10 秒 `console.info('[health]', …)` 一行健康摘要。 |

`__garden.health(windowSec = 10)` 在全量调试面与生产只读快照里都有，返回：
- `boot`：BOOT.marks 各分段（ms），加 `bootDone`。
- `frames`：`{ window, n, p50, p95, max, total }`，单位 ms。
- `longTasks`：`{ count, ms }`，需要浏览器支持 longtask 观察。
- `gl`：`{ lost, restored }`。
- `errors`：`{ uncaught, rejections, loop }`。

## 九、本机浏览器门（B1–B3 相关，独占跑）

    # 纯 node（本批已全绿，复核用）
    npx eslint . && npm run unit && npm run check && node probe/import-audit.mjs && node probe/gate-count-sync.mjs && node probe/preload-manifest-sync.mjs && node probe/draw-estimate.mjs --check && node tools/gen-module-manifest.mjs --check && npm run build:prod

    # A-01 雨丝 / A-02 冬雷 / health 接线 / CDN
    node probe/verify-all.mjs --gates=thunder-guard,weather-coverage,sound-guard,random-guard,smoke,pageerror-guard,runtime-edge-guard,postcard-guard
    #   thunder-guard 全程夏季，不受 A-02 影响；如有门在冬季切 thunder，会被降级为晴（预期内，改门或加 ?wxrule=legacy）
    # 手工读数：控制台 __garden.health()；加 ?health=log 看 10 秒一行
    # CDN：?cdn=https%3A%2F%2F<你的桶>%2F 仍能命中；?cdn=http%3A%2F%2Fexample.com%2F 应警告一行并走本地

## 十、人眼验收（B1–B3）

1. **A-01 雨丝方向**：狂风暴雨或细雨下，原地把视角转一圈，镜前雨丝的倾向应始终与树冠、竹梢倒伏方向一致。顺着风看时雨丝接近竖直。用 `?rainwind=0` 对照，旧版背对风时方向相反。
2. A-02：打开 `#s=winter&w=thunder` 的分享链接应落在冬季晴天，「狂风暴雨」按钮仍是置灰。这一条看行为，不需要细看画面。
3. 上半部分第五节（S 弯茎、泳龟 / 鸭、移动端 L1–L10）仍待看。

## 十一、未做（B1–B3）

- 审计里的 Q-01（闪电 / 烟花灯光仲裁器）、Q-02（S 弯茎法线）、L-04（perfFlags 改用 URLSearchParams）、A-03 / A-04（马速、雁速，前者受重播基线约束）、E-03 至 E-05：都已记录，未修。
- 没有帧时间预算门：health 已能读 p95，但阈值要在真 GPU 上定基线后再加。
- CI 没有在 GitHub 上实跑过，只用 YAML 解析校验了结构。branch protection 需仓库管理员勾选。

## 十二、距"工业级"还差什么（只能真机 / 真 GPU / 人工完成）

1. **全量浏览器门真跑一遍**（`npm run verify`，121 道，约 90 分钟独占），重点是从未跑过的 `mobile-lifecycle-guard`、`context-restore-guard`；并重录 layout-fingerprint 基线（S 弯茎）。
2. **真机矩阵**：iOS Safari、低端 Android，按 MOBILE-DEVICE-CHECKLIST 跑；记录 ≥10 分钟的 `__garden.health()` p50 / p95 与发热。
3. **性能基线与预算门**：在 2–3 档真 GPU 上用 `probe/perf-ab.mjs` 加 health 定 p95 预算，再把它做成门。
4. **人眼验收**：S 弯茎、雨丝方向、泳龟 / 鸭降频连续性。
5. **CI 上线**：推到 GitHub 看 node-gates 绿；打 `browser-gates` 标签试跑一次软渲染 quick 集，必要时放宽阈值；开 branch protection。
6. **发布流水线**：打 tag → build:prod → 部署 Pages 的自动化（目前手工）。
