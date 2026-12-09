# polish14 · 小白视角：看得懂 / 找得到 / 记得住 / 带得走（2026-12-09）

> 负责人：Claude（总司令）。执行：subagent，改码 ≤2 线。**只跑局部门禁，不跑全量 verify。**
> 基线：`cc1abd5`。原则：不动 3D 几何与布局；每项带逃生口 `?viewer=0`（总开关）。

## 0. 一句话诊断
东西够好，但小白**找不到、看不懂、记不住**：面板入口是无字翻盖；引导与 5.4s 开场运镜同时出；文案带工程口吻；宾客到访、节气七十二候、快捷键玩法都埋得太深；离开时没有可带走的"今天"。

## 1. 门禁约束（已核）
- `画质` 二字被 feedback-guard ③⑧ 与 desktop-quality-guard 断言 ⇒ **保留**，不改名。
- 引导文案无断言，可改。
- 「已停止巡游」「投饵惊鲤 · 水波漾开，锦鲤循声而来」原文比对 ⇒ 不动。
- 16-actors.js 有逐帧重播基线 ⇒ 到访字幕只能读状态发 toast，不改演员逻辑。

## 2. 任务（按 感受提升 / 风险 排序）

### V 线 · 看得懂、找得到（index.html / 11-loop / 11c-ux / 13-preload）
| # | 内容 | 风险 | 验收门 |
|---|---|---|---|
| V1 P0 | 翻盖按钮加可见小字「游园设置」（窄屏只露图标+字，不增按钮数） | 中 | mobile-panel、touch-target、panel-icons |
| V2 P0 | 引导等开场运镜结束（intro 完成或被打断）后再弹 | 中 | guide-guard、smoke |
| V3 P0 | 引导三步改白话：「拖一拖转视角，双指/滚轮推近」「换个时辰、季节、天气，园子跟着变」「点「有人带」，跟着走一圈」；手机不出现"右键" | 低 | guide-guard |
| V4 P1 | 开场结束后一句邀请 toast：「点一下池水试试」（仅首次，localStorage 记） | 低 | feedback、pageerror |
| V5 P1 | 触屏隐藏快捷键字母串；去掉流星雨 title 的「（;）」；慢网提示去 URL | 低 | smoke、touch-target |
| V6 P1 | 两句 toast 白话化：帧率不足 →「画面有点卡，已调成更流畅的画质」（保留"画质"）；灰天气补建议「…试试别的天气」 | 低 | feedback |

### M 线 · 记得住、带得走（11e-postcard / 11c-ux / 12j / 16-actors 只读钩子）
| # | 内容 | 风险 | 验收门 |
|---|---|---|---|
| M1 P0 | 明信片题款加当季节气+候名（数据取 12j），如「谷雨 · 戴胜降于桑」 | 低 | postcard-season、longexposure |
| M2 P0 | 首次停留约 25s 后一次性 toast「按 P / 点📷 留一张明信片」 | 低 | feedback |
| M3 P1 | 宾客到访两句字幕（读 VISIT 阶段变化发 toast：「客至，门房通报」「奉茶待客」），**不改 advance()** | 中 | actor-replay、smoke |
| M4 P1 | 「今日所遇」：喂锦鲤/见奉茶/看烟花等记 localStorage，明信片角落列出 ≤3 条 | 中 | postcard、pageerror |
| M5 P2 | 音景首次交互轻提示「点此听园」 | 低 | feedback |

## 3. 不做（本轮）
画质改名、面板重排、新增 3D 内容、成就系统 UI。

## 4. 门禁（局部）
每线收尾：check → unit:core → 上表涉及门 → gate-count-sync。合并后：smoke + pageerror + feedback + guide + mobile-panel + actor-replay。

## 5. 里程碑
| 序 | 内容 | 预估 |
|---|---|---|
| 1 | V1~V3 ∥ M1~M2（P0） | 40 min |
| 2 | V4~V6 ∥ M3~M4 | 50 min |
| 3 | M5、合并验收、CHANGELOG/HANDOFF | 25 min |
