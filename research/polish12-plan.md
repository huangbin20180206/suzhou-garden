# polish12 · 浮层秩序 / 反馈闭环 / 首帧拆账 / 尺度收敛 任务计划书（2026-12-08）

> 负责人：Claude（总监）。执行：A/B 两条改码线（subagent），主线把关。
> 基线：`3f63f48`（master，干净）。**不动 3D 几何与布局基线；只跑局部门禁，不跑全量 verify。**

## 0. 诊断摘要（三路只读调研，2026-12-08）

### 0.1 浮层层级
- `#guide` z=8（index.html:545）< `#caption` 9（:70）/ `#ux-scenes` 9（11c-ux:425）< `#ux-toast` 14（11c-ux:71-75）。
- toast 与引导气泡同为 `top:16px` 居中 ⇒ 新用户第一句引导被 toast 盖住；手机巡游时字幕（top:64）压引导气泡。
- 引导气泡 `top:16px` 未用 `env(safe-area-inset-top)`。

### 0.2 反馈缺口
- toast 单槽无队列（11c-ux:61-96）；busy ms=0 无兜底。
- Shift+1~4（12-env:1660）调 `setQuality(m)` 未带 `{via:'ui'}` ⇒ 无回执，与按钮不一致。
- 环境过渡 2.8s（`ENV.t`）UI 无任何进行中暗示。
- 静默改状态：彩虹机位（改暮+雨后）、梅花机位（改冬）、暴雨自动开音景。
- 接管静默：巡游 / 四季演示 / 流转 / 漫步被拖动或按键打断无提示。
- 触屏点灰掉的天气按钮无反应（只有 title）。
- 长曝/四联同步执行 ⇒ busy toast 画不出；失败用 info 无错误样式。
- 投饵：按钮（12-env:1199）与点水面（11c-ux:594）**不会连发**（feedBait 不经 onPondClick），仅文案不一。

### 0.3 界面与审美
- 速查/闲章浮层（11c-ux:~311-322）内联样式；input 14px（iOS 聚焦放大）；按钮高约 24px；无门禁覆盖。
- 小字对比度估算 3.4~3.8:1（`--ui-ink-dim` 再叠 opacity；11c-ux:320/504）。
- focus-visible 缺：`#ux-scenes button`、`#guide .g-acts button`、闲章按钮。`#hover-label` aria-live 噪声。
- 硬编码色：#caption/#hover-label/#guide/佳境条/速查；红色三套（#b84434/#B23A2E/rgba(178,58,46)）。
- 动效 9 种时长、5 种缓动、1 处 `transition:all`；reduced-motion 未覆盖 guide ring/滑块/#hud 等。
- 手机面板 `max-height:calc(100vh - 140px)`（:607）未用 dvh。
- `#env-groups` 触控高约 20px。
- 圆角 10 种、阴影 8 种（黑/暖棕混用）、字号 13 档、字距 10 档。

### 0.4 效率
- **更正**：`cameraStill()` 已零分配（11-loop:654-665），plan11 §4 的“未做”已过期。
- `QOS.state()` 每帧 1 处（AA.tick:674），约 3 对象/帧。
- 首帧 853ms 无实测分解。候选：暖机跳过初始隐藏对象 ⇒ 首帧 applyPresence 翻可见现场编 program（HOT-8，推断）；首帧光向变化重渲 6144² 阴影（HOT-9，推断）。
- draw 大头：风摆植被 InstancedMesh 被 09-lights:78 拦截不合并（HOT-12）；灯笼每盏 6 Mesh，4 个同为 woodDark（HOT-11）。

## 1. 原则（沿用 polish11 §1，追加三条）
1. 不改 DOM 存在性 / data-* / 按钮文案；白天视觉逐字节不变（新令牌白天值 = 现值）。
2. 反馈单点出口 `HOOKS.feedback`；新增文案一律走它。
3. 每项带逃生口：`?toastq=0`、`?zlayers=0`、`?firstwarm=0`、`?lampmerge=0`。
4. **效率项先量后改**：没有前后读数的项不落码。
5. A 线不碰 `src/11-loop.js`；B 线不碰 index.html / 11c-ux / 12-env。

## 2. 任务

### A 线（界面 + 反馈）
| # | 内容 | 落点 | 验收 |
|---|---|---|---|
| A1 P0 | 层级令牌 `--z-hover:7/--z-env:8/--z-caption:9/--z-guide:8（原计划 12，会改变引导与面板上下关系、违反白天逐字节不变，主线定保持 8，靠 body.guide-on 让位解决重叠）/--z-toast:14/--z-sheet:15`；`body.guide-on` 时隐藏字幕、toast 下移到引导下方；气泡 `top:max(16px,calc(env(safe-area-inset-top,0px)+8px))` | index.html、11c-ux | guide-guard、safe-area-guard、mobile-panel-guard |
| A2 P0 | toast 队列：busy/error 优先不被 info 覆盖；同文案去重；busy 8s 兜底；`kind:'error'` 样式 | 11c-ux | feedback-guard 扩项：连发两条都可见、busy 兜底消失 |
| A3 P0 | Shift+1~4 带 `{via:'ui'}` | 12-env:1660 | feedback-guard 新项 |
| A4 P1 | 灰天气按钮点击 ⇒ 说明原因；彩虹/梅花/暴雨开音景 ⇒ 一句说明；巡游/演示/流转/漫步被接管 ⇒“已停止××”；投饵文案统一 | 12-env | feedback-guard 新项 |
| A5 P1 | 过渡期 `#env.transitioning`（细线呼吸，读 `ENV.t<1`，节流写类） | 12-env、index.html | smoke、pageerror |
| A6 P1 | 长曝/四联 busy 后 rAF×2 再算（仍在同一同步链完成，见 plan11 §3 风险表） | 11e-postcard | longexposure-guard、postcard-season-guard |
| A7 P0 | 统一 focus-visible；`#hover-label` 去 aria-live | index.html、11c-ux | smoke:571、touch-target-guard |
| A8 P0 | 速查/闲章改 class；`(hover:none)` 下 input 16px、按钮 min-height 44px；配色走令牌 | 11c-ux | 人工手测（无门禁覆盖） |
| A9 P1 | 令牌收敛：`--ui-hud-bg/fg/bd`、`--ui-red`、`--ui-ink-mute`（去 opacity 叠加，小字 ≥4.5:1）、`--ui-dur-fast/.15s --ui-dur/.25s --ui-dur-slow/.5s --ui-ease`、去 `transition:all`、reduced-motion 补齐 | index.html、11c-ux | theme-tokens-unit 扩项、panel-icons-guard |
| A10 P1 | 面板 `max-height` 补 dvh；`#env-groups` 窄屏伪元素扩命中区到 44px | index.html | mobile-panel-guard 全档、panel-groups-guard |
| A11 P2 | 圆角 / 阴影 / 字距令牌（只动面板外元素） | index.html | 截图比对 1 张 |

### B 线（效率，先量后改）
| # | 内容 | 落点 | 验收 |
|---|---|---|---|
| B0 | 取证脚本 `outputs/_diag/firstframe-2026-12-08.mjs`：首帧前后 `renderer.info.programs.length`、阴影刷新次数、render.calls | 新文件（gitignore） | 产出数字 |
| B1 HOT-8 | 若 B0 显示首帧新增 program：彩排帧前先 `applyPresence(ENV.cur)` 落定 | 11-loop | warmboot-guard、smoke、season-demo |
| B2 HOT-9 | 若 B0 显示首帧重渲阴影：彩排前落定 ENV/光向 | 11-loop | warmboot-guard、shadow-cover |
| B3 HOT-10 | `QOS.peek()` 零分配；`state()` 不变 | 11-loop | aa-progressive |
| B4 HOT-11 | 灯笼 4 个 woodDark 部件局部合并（不动 `_volMeshes/_splashMeshes`） | 12d-lantern | 灯笼相关 probe、shadow-cover、draw-estimate |
| B5 HOT-12 | **只量不改**：draw-estimate 静态估算放行同材质同几何风摆实例能省多少 draw，写入 HANDOFF | 只读 | — |

## 3. 风险表（追加 polish11 §3）
| 想改 | 会碰的门 | 必须保住 |
|---|---|---|
| z-index / 字幕隐藏 | guide-guard、safe-area-guard | 新位置用 `max(原值, env()+N)`；桌面 guide 38px 不动 |
| toast 队列 | feedback-guard、pageerror | `#ux-toast` 仍是唯一节点；`?feedback=0` 全静默 |
| 过渡类写入 | smoke、性能 | 只在 `t` 跨越 1 时写类，不每帧写 DOM |
| 明信片让帧 | longexposure / postcard-season | 不改成 Promise；探针能同步拿结果 |
| 首帧暖机调整 | warmboot-guard（800ms 阈值不调） | HOT-3 的 `_warmDone` 语义不变 |
| 灯笼合并 | 阴影、灯笼探针 | castShadow 一致；摆动 pivot 不变 |

## 4. 门禁（局部）
- 每条线收尾：`npm run check` → `npm run unit:core` → 本线涉及门（上表） → `gate-count-sync`。
- 合并后：`npm test`（smoke 56）+ `pageerror-guard` + `mobile-panel-guard` + `feedback-guard` + `warmboot-guard`。
- **不跑** `npm run verify` 全量（需老黄明确指令）。

## 5. 里程碑
| 序 | 内容 | 预估 |
|---|---|---|
| 1 | A1/A2/A3/A7（P0）∥ B0 取证 | 40 min |
| 2 | A4/A5/A6/A8 ∥ B1~B4（按 B0 数字取舍） | 60 min |
| 3 | A9~A11 令牌收敛 ∥ B5 量化 | 40 min |
| 4 | 合并、局部门禁、HANDOFF / CHANGELOG | 20 min |
