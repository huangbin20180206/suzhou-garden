<!-- status: archived · last-verified: 2026-12-17 · owner: Hark -->

# HANDOFF 2026-12-08 · polish11（界面 / 反馈 / 效率 / 审美）

基线：`a114b25`（master，工作区干净）。计划书：[`research/polish11-plan.md`](../research/polish11-plan.md)。

## 一、这一轮做了什么（一句话版）

夜景里的面板不再是一块亮白疙瘩；51 枚按钮读成 6 个区块并多了一条组导航；
点明信片 / 换画质 / 撒饵 / 双击聚焦都会给一句回执；渲染循环里去掉两处每帧分配，
并撤回了一处"拿命中区换观感"的入场缩放。

## 二、改动清单

| 文件 | 段 | 内容 |
|---|---|---|
| `index.html` | `:root` 34-49 | 新增 10 个面板语义令牌，白天值 = 旧硬编码的逐字节复制 |
| | 146-197 | `.drawer-content` / 尖角 / 按钮 / `.lbl` / `.hint` / 时辰条全部改引用新令牌；入场改为纯位移 |
| | 201-220 | 组间渐隐分隔线（绝对定位，零占位） |
| | 700-768 | `#env-groups` 组导航样式（180px 宽、贴面板顶 6px、展开才显示） |
| | 8 个 `.row` | 各加 `data-group`，DOM 结构与顺序一字未动 |
| `src/12-env.js` | 575-585 | 昼夜翻转时追加 10 条暗值写入（同一节流，过渡帧不重写） |
| | 866-876 | 换季后若本季有被禁天气 ⇒ `HOOKS.feedback` 说明 |
| | 1167-1170 | 画质按钮传 `{ via:'ui' }`（B 线回执的唯一接口） |
| | 1188-1196 | 鱼趣按钮补回执 |
| | 1277-1355 | 模块顶层注入 `#env-groups`（4 枚 span、挂在 `#env` 内、transform 免疫定位） |
| `src/11c-ux.js` | 39-95 | `toast(msg, ms, kind)`；`feedback()` 出口；`?feedback=0` 逃生口；`.busy` 呼吸光 CSS |
| `src/11e-postcard.js` | 45-60, 188-200, 266-278, 373-385 | 三个"下载"入口的忙碌态与完成/失败回执；**数据函数一个字没动** |
| `src/11-loop.js` | 393-400 | 向 postcard 注入 `feedback` 取值闭包 |
| | 467-470, 538-541, 560-563 | 画质切档回执 / QOS 首次降档提示 / AA 快照预分配 |
| | 2520-2530 | `HOOKS.focusLabel`（供 02-scene 反问中文名） |
| `src/02-scene.js` | 185-196 | 双击聚焦命中后 `feedback('已聚焦：<名>')` |
| `src/12e-precip.js` | 184-198, 246-260 | 室内禁区并集外包粗判（模块加载时算一次） |
| `probe/*` | — | 新增 `theme-tokens-unit` / `panel-groups-guard` / `feedback-guard`；登记进 `verify-all` / `_gate-tags` / `_static-inventory` / `package.json` |

## 三、验证结果（本机，2026-12-08）

| 门 | 结果 |
|---|---|
| `npm run check` | PASS（72 模块 / 573 文件 UTF-8） |
| `npm run unit:core` | 358 pass / 0 fail |
| `npm run unit:light` | 231 pass / 0 fail |
| `gate-count-sync` | ALL PASS（134 道门 / quick 47 道 / 探针 213 个） |
| `mobile-panel-guard` | ALL PASS（68 项，五个视口） |
| `panel-icons-guard` | ALL PASS（6 项） |
| `touch-target-guard` | ALL PASS（21 项） |
| `safe-area-guard` | ALL PASS |
| `guide-guard` | ALL PASS（21 项） |
| `panel-groups-guard` | ALL PASS（19 项，新） |
| `feedback-guard` | ALL PASS（6 项，新） |
| `theme-tokens-unit` | 8/8（新） |
| `smoke` | ALL PASS（56 项） |
| `aa-progressive-guard` | ALL PASS（50 项） |
| `indoor-precip-guard` | ALL PASS（12 项） |
| `desktop-quality-guard` / `postcard-season-guard` / `longexposure-guard` / `legibility-guard` | 全绿 |
| `pageerror-guard` | **1 红：`storm:click失败` —— 基线 `a114b25` 干净工作区同样红**，非本轮回归 |

**未跑**：`npm run verify` 全量（134 道，约 90 分钟）。理由：本轮未碰几何 / 布局基线 /
actor 回放基线，且全量要求独占机器。发布前仍应在真 GPU 上补跑一次。

## 四、已知未做 / 留给下一轮

1. **计划书 §2.4 的 5 条效率项**（HOT-2/3/4/5/7，带行号与风险，见 plan §4 表）：都是"改变一帧内做多少事"，
   需要单独的 pixel / 性能 A/B 验证预算。
2. **夜间"面板合成亮度下降 ≥55%"没有像素测量**：只量了计算样式（245.6 → 26.2）。夜景截图受背后场景
   影响，没有可用基线；如需数值化，应在固定机位 + 固定时段下补一张基线图。
3. **`#caption` / `#hover-label` 未纳入主题**：它们本身就是深底浅字，夜里可读；如果要彻底统一，
   再加令牌即可（当前已用 `--ui-fg` 系列）。
4. **真机未验**：`docs/MOBILE-DEVICE-CHECKLIST.md` 的 L1~L10 与本轮无关，但组导航在真机会话里的
   触感、滚动惯性需要在真机上确认一次。
5. **`pageerror-guard` 的 `storm:click失败`** 建议单独开一条：根因像是 `page.click` 在 2.8s 环境过渡
   中途派发后等不到稳定态，属于探针写法而非产品缺陷（产品状态实测已 `weather=storm`）。修法是
   点击前 `settleEnv()` 或在探针里改 `page.click(..., { force:true })`，但这条改动属于门禁口径，
   应由维护者拍板。

---

## 五、polish11b 追加（同日 · 未做事项 1 与 3）

### 5.1 `pageerror-guard` 偶发红

- **定性**：偶发（连跑三次红/绿/绿）。红的那次 Playwright 停在 "performing click action"，
  不是 "waiting for element to be visible/enabled/stable" ⇒ 元素找到了、开始点了，但动作没在预算内返回。
  storm 点击会同步开音景（创建 AudioContext）并起 2.8s 过渡，软渲染机上该帧被拖长。
- **修法**：`timeout: 8000` → `scaleMs(8000)`。只放大预算，判据不动。
- **刻意没做**：`force: true` —— 会连带绕掉"面板被遮 / 命中区塌"的判据。
- **复核**：在 `878e543` 上同样复现 ⇒ 既有偶发。

### 5.2 五条效率项（HOT-2/3/4/5/7）

见 `research/polish11-plan.md` §4 的表。要点：

| 项 | 关键约束 |
|---|---|
| HOT-3 | `HOOKS.aoActive` / `HOOKS.warmDone` 双门，**拿不到发布就当 AO 开着**；12f 不能静态 import 10-post/11-loop |
| HOT-4 | 相机静止才节流；首帧/上下文恢复/`waterBusy` 一律不节流 |
| HOT-5 | 先 `clearUpdateRanges` 再 `addUpdateRange`；`?preciprange=0` 回旧 |
| HOT-7 | 仅前台且非 `navigator.webdriver` 才用 32ms；`?bootbudget=N` |

### 5.3 复核到的既有红（非本轮）

- `warmboot-guard`「首帧段 ≤800ms」实测 **853ms**，在 `878e543` 上 **857ms** —— 既有临界。
  未调阈值（改门禁口径是另一个决策，需维护者拍板）。
