# polish11 · 界面 / 反馈 / 效率 / 审美 四维升级 任务计划书（2026-12-07）

> 负责人：Claude（PM/总监视角）。执行：subagent 分线，主线把关。
> 基线：`a114b25`（master，工作区干净）。定位：在 polish10 系列"把景物做细"之后，
> 这一轮**不动 3D 几何与布局基线**，只动 UI 层、反馈层与渲染循环里的低风险热点 ——
> 原因：几何改动要重录二进制基线、要 90 分钟全量 verify，与"界面/反馈/效率/审美"的诉求不对称。

## 0. 现状诊断（有证据，非印象）

### 0.1 界面（UI 信息架构）

| 问题 | 证据 | 影响 |
|---|---|---|
| 面板把 **51 个按钮平铺成 8 行**，无分组层级 | `index.html:839-1010`（8 个 `.row`）；实测 390×844 下 scrollH 691 / clientH 691，恰好塞满 | 用户要在 51 枚里"横着找"目标；手机上一屏放满、没有视觉分块，读起来像一堵按钮墙 |
| 分组只靠 `.lbl` 三个字（时段/季节/天气/陈设/画质/导览/花木/留影） | 同上 | 8 个标签同权重，看不出"环境三轴 / 景致事件 / 导览机位 / 留影输出"这四层语义 |
| **夜间面板仍是米白** | `src/12-env.js:564-572` 已按昼夜写好 `--ui-panel/--ui-bg/--ui-bd/--ui-on-bg/--ui-on-fg`，但 `index.html:137/197/200` 等 20 处仍写死 `--江南-米白`；全仓 grep `var(--ui-panel)` = 0 命中 | 夜景里一块亮白面板糊在画面上，是当前最刺眼的"不现代"点 |
| 佳境条 / 速查浮层 / toast 各用一套硬编码色 | `src/11c-ux.js:388`（rgba(252,248,238,.86)）、`:47`（rgba(252,248,238,.93)） | 夜里同样发亮，且与面板不同色，三块浮层像三个设计师做的 |

### 0.2 互动反馈（操作 → 回执）

| 操作 | 现状 | 证据 |
|---|---|---|
| 明信片 / 长曝 / 四联 | ❌ 同步阻塞（长曝 28 帧≈0.5s、四联切 4 季），**无忙碌态、无完成回执**，失败仅 console.warn | `src/11e-postcard.js:167-183`、`:216-255`、`:271-306` |
| 画质四档 | ⚠️ 只有 `.on`/`aria-pressed`，无"已切到均衡" | `src/11-loop.js:467-473` |
| QOS 自动降档 | ❌ 只 `console.log` | `src/11-loop.js:552-558` |
| 鱼趣按钮 | ❌ 无 toast（点水面有 toast，按钮分支没有） | `src/12-env.js:1170-1173` vs `src/11-loop.js:288-290` |
| 天气禁用态 | ⚠️ 只有原生 `title`；**触屏无 hover ⇒ 点了毫无反应** | `src/12-env.js:1006-1010` |
| 双击聚焦 | ❌ 只改 `controls.target`，无任何确认 | `src/02-scene.js:175-190` |
| 季节切换 | ⚠️ 仅 `.on`，且会静默取消"跟随节令" | `src/12-env.js:796-801` |

### 0.3 运行效率

（第三路调研结论，见 §2.4）

### 0.4 现代审美

- 宣纸米白 + 木褐描边 + 4px 圆角的语言本身成立，问题在**没有层次**：面板、按钮、
  组标签、浮层四者底色对比几乎相同（米白 .94 / 白 .50 / 白 .60），夜里更是一块白。
- 缺"材质感"：`backdrop-filter:blur(8px)` 只写了一次（`index.html:141`），按钮没有玻璃感。
- 动效节奏不统一：方印 .18s、面板 .26s、按钮 .25s、toast 无过渡。

---

## 1. 改进原则（先立规矩，再动手）

1. **不改 DOM 存在性**：不新增/删除/移动按钮节点，不改 `data-act/data-view/data-axis/data-quality`
   与按钮 textContent —— 40+ 探针按这些找元素（见 §3 风险表）。
2. **白天视觉逐项不变**：所有配色改走 CSS 变量，且变量的**白天值**等于现有硬编码值
   （逐字节相等），夜里才翻转。这样"桌面像素不变"这条纪律不被破坏。
3. **反馈层单点出口**：新增一个 `feedback()` 函数（kind: info/done/busy），内部复用既有
   toast；所有补点都调它，不各自造壳。
4. **同步重活前先 paint**：长曝/四联这类同步阻塞，忙碌态必须用"先让浏览器画一帧再干活"
   （`requestAnimationFrame` 两次 / `setTimeout(0)`）落地，否则 toast 永远看不见。
5. **每项带逃生口**：`?theme=paper`（回旧配色）、`?feedback=0`（关新反馈）、
   `?groups=0`（关分组视觉）—— 与项目惯例一致。

---

## 2. 任务清单

### 2.1 T1 · 夜间主题统一（现代审美 · P0）

**目标**：面板 / 佳境条 / 速查浮层 / toast / 字幕，夜间自动转"深色玻璃"，白天保持米白。

**落点**
- `index.html`：把 `#env .drawer-content`、`#env button`、`#env .lbl`、`#env .hint`、
  `.drawer-toggle`、`.time-marks`、`#stats`、`#caption`、`#hover-label` 里写死的
  `--江南-米白 / 木褐 / 墨黑` 换成新令牌：
  `--ui-surface`（面板底）、`--ui-surface-2`（按钮底）、`--ui-line`（描边）、
  `--ui-ink`（主字）、`--ui-ink-dim`（次字）、`--ui-on-bg/--ui-on-fg`（选中态）。
- `:root` 定义白天值 = 现值的逐字节复制；`body.night-ui`（或复用 `ENV.time==='night'` 时
  已有的 `--ui-*` 写入）覆盖为暗值。
- `src/12-env.js:564-572`：扩写为同时写新令牌（现在的 `--ui-panel` 等保留，向后兼容）。
- `src/11c-ux.js:388/47`：佳境条与 toast 改用 `var(--ui-surface, rgba(252,248,238,.86))`。

**验收**
- 固定两张截图（1440×900 日 / 夜），日图与基线逐像素差 < 0.5%（允许字体抗锯齿波动取 1%）；
  夜图面板中心亮度下降 ≥ 55%。
- `npm run check && npm run audit` 绿。
- 新单测 `probe/theme-tokens-unit.mjs`：断言 `:root` 白天令牌值 = 旧硬编码值、
  暗值亮度 < 白天值的 40%、`var(--ui-surface)` 在面板/佳境条/toast 三处都被引用。

**风险**：`panel-icons-guard` 断言"图标色 ≠ 文字色"与 disabled 的 `grayscale+opacity<.5`
—— 只改底/字色不动 `::before` 规则即可；`.on` 底改深后图标 brightness 规则照旧生效。

### 2.2 T2 · 面板分组视觉 + 组导航（界面 · P0）

**目标**：51 枚按钮读成 4 个区块，且手机端能一键跳到目标组。

**落点（零 DOM 结构变动）**
- 给 8 个 `.row` 各加一个 `data-group` 属性：
  `env`（时段/季节/天气）、`scene`（陈设）、`view`（导览）、`flower`（花木）、
  `out`（留影）、`q`（画质）。纯属性，不改顺序、不改标签。
- CSS：同组行之间加组长竖线（`::before` 一根 2px 木褐短线在行首 `.lbl` 上方）；
  组与组之间 `margin-top` 6px + 一条 1px 渐隐分隔线。
- 面板顶部（`.drawer-content` 首个子元素位置，用 `::before` 或插入一个**非 button** 的
  `nav`）加"组导航"：4 枚文字标签（环境 / 景致 / 导览 / 留影）。点击 = 对该组第一行
  `scrollIntoView({block:'nearest'})` + 标签高亮 1.2s。
  - 导航标签是 `<span role="button" tabindex="0">` 而非 `<button>`：
    避免 `smoke.mjs:571`（`#env button` 全员必须 `aria-pressed`）与
    `panel-icons-guard`（`#env button[data-ic]` 计数）的连锁红。
- 窄屏媒体查询里，组导航 `position:sticky; top:0`，面板滚动时始终可点。

**验收**
- `mobile-panel-guard` 全档绿（390/820/640/900/1440），重点两条：
  1440 下无行 >56px；手机档 `scrollH-clientH <= 2`（组导航高度必须从 padding 里挤出来，
  实测预算：现 padding 6+6，导航 26px ⇒ 需要把窄屏 `.row` gap 3→2、按钮 padding 9px→8px 找补）。
- 新探针 `probe/panel-groups-guard.mjs`：① 8 行都带 `data-group`；② 组导航 4 枚且
  `pointer-events` 可点；③ 点击"留影"后该行 `getBoundingClientRect().top` 落在面板可视区内；
  ④ 320px 无横向溢出；⑤ 负例：删掉一个 `data-group` 必须判红。

**风险**：`probe/_ui-drawer-shot.mjs:89` 断言"恰好 6 行"（非门禁，但会红）——
同步改成"读过 `data-group` 的行数 ≥ 6"。面板一屏放得下这条最紧，先量后改。

### 2.3 T3 · 反馈补全（互动 · P0）

**落点**
- `src/11c-ux.js`：`toast()` 升级为 `toast(msg, ms, kind)`，`kind` 决定左侧小印
  （`·` info / `✓` done / `…` busy）与底色微差；保留旧签名兼容。
- 新增 `HOOKS.feedback` 挂到 `00-config`，供深层模块（postcard、loop）调用而不引入环。
- 明信片/长曝/四联（`11e-postcard.js` 三处）：入口 `feedback('正在钤印…',0,'busy')`
  → 下一帧再算（`setTimeout(0)`）→ 完成 `feedback('已存为明信片','done')`；
  按钮在计算期间加 `aria-busy="true"` 与 `.busy` 类（CSS：轻微呼吸光）。
- 画质（`11-loop.js:467-473`）：切档后 `feedback('画质：均衡')`。
- QOS 自动降档（`11-loop.js:552-558`）：首次降档 `feedback('帧率不足，已自动降到性能画质')`，
  同一次会话只提示一次。
- 鱼趣（`12-env.js:1170`）：走 `HOOKS.feedback('投饵惊鲤 · 水波漾开')`。
- 双击聚焦（`02-scene.js:175-190`）：聚焦成功后复用 `#hover-label` 闪一下被聚焦物名（1.2s）。
- 季节切换导致天气禁用：`applyState` 后若本季有禁用天气，`feedback('冬季：暴雨 / 雪霁不可用')`。

**验收**
- 新探针 `probe/feedback-guard.mjs`：① 点明信片后 200ms 内 `#ux-toast` 文本含"钤印"；
  ② 2s 内出现"已存"；③ 长曝期间按钮 `aria-busy=true`；④ 点"鱼趣"出现 toast；
  ⑤ 切画质出现 toast；⑥ 冬季选中后出现禁用说明；⑦ `?feedback=0` 时上述全不出现（负例）。
- `pageerror-guard` / `smoke` 全绿（toast 是新增 DOM，不碰既有元素）。

### 2.4 T4 · 运行效率（效率 · P1，按第三路调研定）

见 §4（调研结论回填后定稿，只做低风险项）。

### 2.5 T5 · 现代审美细节（P1）

- 面板入场：`translateY(10px) scale(.985)`，`cubic-bezier(.2,.8,.2,1)` 220ms。
- 按钮：去掉 `box-shadow:0 1px 3px`（浊感来源），改 `border:1px solid var(--ui-line)` +
  悬停 `background:var(--ui-surface-2)` + 微上浮 1px；选中态保留内阴影但减到 1px。
- 方印：展开时 `::before` 图标转 45°（✦ → 视觉上"开"）。
- 组导航标签：小号、字距 .2em、当前组下加 1px 朱砂短线。
- 全部动效在 `prefers-reduced-motion` 下归零（已有该媒体查询，补进新增规则）。

### 2.6 T6 · 门禁与文档

- 新增三道门 + 三道单测（见各节），全部登记进 `probe/verify-all.mjs` 与
  `probe/unit-inventory-unit.mjs`、`_gate-tags.mjs`。
- 同步 README 门数 / 模块数、CHANGELOG、`docs/HANDOFF-2026-12-07-polish11.md`。

---

## 3. 风险表（改之前先看这张）

| 想改 | 会碰的门 | 必须保住 |
|---|---|---|
| 面板颜色 / 主题令牌 | `panel-icons-guard`（图标色≠文字色、`.on` brightness、disabled grayscale） | `::before` 的颜色规则与 filter 规则不动；只换底/字令牌 |
| 面板尺寸 / 行高 / padding | `mobile-panel-guard:154-159`（1440 行 ≤56px）、`:260`（一屏放下 ≤2px）、`smoke:571`（≥44px）、`touch-target-guard:141-147` | 1440 下不增加行高；手机按钮 ≥44；桌面 slider 22px、guide 38px 不动 |
| 面板加子元素 | `smoke:571`（`#env button` 全员 `aria-pressed`）、`panel-icons-guard:77`（`[data-ic]` 计数） | 新加的组导航用 `<span role=button>`，**不是** `<button>`，也不带 `data-ic` |
| 按钮文案 | `smoke:637-642`（`停■`/`巡游▸` 精确）、`postcard-season-guard:49-52`（`四联`+`▦`） | 这两处文案与字形一字不改 |
| `#env` 定位 | `safe-area-guard:82-84`（四边计算值与无安全区版相等） | 保持 `left + bottom` 定位，所有浮层用 `max(原值, env(safe-area-inset-*)+N)` |
| 明信片/长曝改成异步 | `longexposure-guard`、`postcard-season-guard`、`pixel` 类基线与 `_smoke` 时长 | 必须**仍是同步完成**（`setTimeout(0)` 后同一任务内跑完），只把忙碌态提前一帧；不得改成 Promise 让探针等不到 |
| 新增 toast 文案 | `_chrome.mjs:31` 的 `#stats` 选择器、（无其它） | toast 是 `position:fixed` 新节点，不进面板、不改布局 |

---

## 4. 效率项（调研结论回填 · 2026-12-08）

第三路只读调研（热点扫描）结论：**统计行 / getBoundingClientRect / 音景 / 锦鲤 / 阴影 / matrixOnce /
draw 台账均已达标记**，只有 7 条可做。本轮只落了**不改判据、不改视觉**的 3 条：

| # | 位置 | 改法 | 风险 | 状态 |
|---|---|---|---|---|
| HOT-1 | `11-loop.js:611-660` | AA 相机快照改预分配 `Float64Array(7)`（运动时 60 次/s 分配 → 0） | 低 | ✅ 已落，`aa-progressive-guard` 50 项全绿 |
| HOT-2 | `05-water.js:277` | Reflector 相机快照同类预分配 | 低 | ✅ 已落（polish11b），`fresnel-guard` / `refract-guard` 全绿 |
| HOT-3 | `12f-season.js:144` | `applyPresence` 在无 GTAO 且无通道翻转时提前 return | 低 | ✅ 已落（polish11b），靠 `HOOKS.aoActive` / `HOOKS.warmDone` 双门 |
| HOT-4 | `05-water.js:168` + `11-loop.js:1634` | 折射 pass 相机静止时每 3 帧刷一次 | 低–中 | ✅ 已落（polish11b），`refract-guard` 11 项 + koi/duck 全绿 |
| HOT-5 | `12e-precip.js:283` | 雨雪 attribute 用 `addUpdateRange` 只传活跃段 | 低 | ✅ 已落（polish11b），`?preciprange=0` 逃生口 |
| HOT-6 | `12e-precip.js:246` | 室内禁区先做并集外包粗判 | 低 | ✅ 已落，`indoor-precip-guard` 12 项全绿 |
| HOT-7 | `08-assemble.js:150` | 延迟批预算 24→32ms（仅前台、非 webdriver） | 低 | ✅ 已落（polish11b），`?bootbudget=N` 逃生口 |

**验证说明**：HOT-2/3/4/5/7 落地后串行复核了 `smoke`(56) / `aa-progressive`(50) / `refract`(11) /
`season-demo`(23) / `gtao-halfres`(6) / `indoor-precip`(12) / `thunder`(29) / `mist`(25) /
`shadow-cover`(18) / `legibility`(7) / `koi-behavior`(26) / `duck`(4) / `fresnel`(7) /
`context-restore`(33) / `pageerror`(18) 全绿。**未做逐项 A/B 性能量测**（需独占机器 + 固定条件脚本），
各项收益按调研估算记录在 CHANGELOG，不作为已证实数字。

---

## 4.1 已确认的效率事实（本轮自测）

- 1440×900、夏·午·晴：`draw calls 534`、`triangles 3.23M`、`fps 30`（软渲染，非真机）。
- `src/09-lights.js:446` 已做阴影按需更新（`autoUpdate=false`），这是既有优化，不动。
- `src/11-loop.js:1602-1614` 统计行 0.5s 节流，含 `toLocaleString()` —— 每 0.5s 一次，可接受；
  但 `techOnly` 在生产环境为空串 ⇒ 只写两行常量，已是最省。

---

## 5. 里程碑与验收顺序

| 序 | 内容 | 预估 | 验收 |
|---|---|---|---|
| 1 | T1 主题令牌 + 单测 | 60~90 min | twin 截图 + theme-tokens-unit |
| 2 | T2 分组视觉 + 组导航 + 探针 | 90~120 min | mobile-panel-guard 全档 + panel-groups-guard |
| 3 | T3 反馈补全 + 探针 | 90 min | feedback-guard + pageerror-guard + smoke |
| 4 | T5 审美细节 | 40 min | 截图比对 + reduced-motion |
| 5 | T4 效率（低风险项） | 60~90 min | perf A/B 或 draw-estimate |
| 6 | 文档 / 计数同步 | 30 min | gate-count-sync |

**合入前必跑**：`npm run check` → `npm run audit` → `npm run unit` → `npm test`（56 项）
→ 涉及面板三道门单独跑（mobile-panel / panel-icons / pageerror）→ `npm run verify -- --changed`。

**不做**：`npm run verify` 全量（90 分钟）——本轮不碰几何/布局基线/actor 基线，
全量留到发布前由维护者在真 GPU 上跑。
