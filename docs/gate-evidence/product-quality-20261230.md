# 产品化质量推进实测证据（零画质妥协版） · 2026-12-30

> 分支：`feat/product-quality-20261230`（基于 `chore/governance-20261217` `e684f40`，未提交 / 未推送）。
> 原则：**高画质绝不妥协，只削肉眼完全看不到的浪费**。此前初版的「主通道卵石减面」与「QoS L3/L4 树叶减密 / 折射降频」已全部撤回，保证全档位、全场景保持 100% 原版雕塑细节与树叶丰度。

## 1. 测试环境

- 硬件 / 后端：`ANGLE (Intel, Intel(R) Iris(R) Xe Graphics (0x0000A7A0) Direct3D11 vs_5_0 ps_5_0, D3D11)`，`softwareGL: false`，`tier: low`
- 交付物：`dist/` 生产构建（`buildHash 6bb1a888be`，135 模块压缩 1,139,956 B / gzip 491,415 B）
- 诊断脚本：`outputs/_diag/verify-zc-20261230.mjs`、`outputs/_diag/ab-refract-sameframe.mjs`、`outputs/_diag/verify-night-fest-20261230.mjs`、`outputs/_diag/product-profile-20261230.mjs`（本地诊断产物，不入库）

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

## 4. 视觉核查

- `outputs/_diag/09-mobile-prod-stats-390.png`：实机截图确认 390×844 生产非调试态下 `远 香 堂 [园]` 与两行触屏提示完全分离、零重叠、无右溢出。
- `outputs/_diag/10-night-fest-after.png` / `outputs/_diag/12-night-fest-hero-closeup.png`：实机确认前景立峰由死黑剪影恢复出清晰皱褶与孔洞层次，围墙红灯笼呈现古铜金盖与朱红暖芯，树挂花灯去除了冷蓝/翠绿霓虹感、转为温润古典上元暖色丝绢灯，近景可见暗木盖与不发光挂绳。
- 其余 8 机位实机截图（夏正午主景、花圃、窗棂、冬季覆雪、飞瀑雾带、夜灯会、竖屏园签、横屏园签）均保持此前审阅全通过状态，且本次主画面卵石已恢复 100% 原版高模、树叶密度 100% 恢复。

## 5. 验证结果

- **纯 Node 检查全绿**：`npm run check`（135 模块、0 no-undef、746 文件 UTF-8）、`npm run -s unit`（core + light + actor）、`npm run -s audit`、`node probe/module-size-guard.mjs`（**0 模块债 · 0 函数债**，`src/05-water.js` 792 行 ≤ 800，`src/12a-presets.js` 776 行 ≤ 800）、`node probe/gate-count-sync.mjs`、`node probe/docs-sentinel.mjs`、`node probe/verify-all.mjs --kind=node`（52/52）。
- **夜游灯会批次新增回归（8/8 串行全绿）**：`festival-guard`（23/23，`nearWhitePct 0%`）、`festival-lanterns-guard`（19/19，同态夜基线灯会增量 `min=+8` ≤ 30）、`lampvol-guard`（47/47）、`night-sky-guard`（16/16）、`stone-audit`（16/16）、`pmrem-env-guard`（19/19）、`layout-fingerprint`（2/2，总指纹 `3193800378` 零漂移）、`smoke`（57/57，`draw calls 362`、`triangles 2,843,676`）。
- **首轮零妥协批次浏览器门禁（14/14 串行全绿）**：
  - 第一批（8/8）：`safe-area-guard`、`touch-target-guard` (21)、`refract-guard` (13/13，两轮 11/11 锦鲤全中)、`refract-coverage` (6/6)、`layout-fingerprint` (2，总指纹 `3193800378` 零漂移)、`narrow-occlusion-guard` (8)、`yuanqian-guard` (14)、`mobile-panel-guard` (68)
  - 第二批（6/6）：`mobile-lifecycle-guard`（52/52，iPhone 13 + Pixel 7）、`desktop-quality-guard`（13）、`warmboot-guard`（8/8，首帧 606ms vs 无暖机 33323ms）、`loading-guard`（18/18）、`gl-warning-guard`（5/5）、`smoke`（57，`draw calls 362`、`triangles 2,843,676`）
- `sw.js` 未变更（`index.html` 与 135 模块清单结构不变，仍为 `CACHE v126`）。
- 未做项：真机 iOS/Android 触控温控复核、发版前独占全量 `npm run verify`（约 90 分钟）。
