<!-- status: archived · last-verified: 2026-12-17 · owner: Hark -->

# HANDOFF 2026-12-09 · polish12 + polish13（评审收尾）

> 计划书：`research/polish12-plan.md`。逃生口总表见 CHANGELOG「polish12」条目。

## 一、一句话版
小字可读、toast 有队列、灰按钮会说原因；首帧 638 → 约 351ms，主 pass draw 483 → 458。polish13 只做评审收尾，不动画面。

## 二、提交
| 提交 | 内容 |
|---|---|
| `19de3e3` | 暖机彩排前 prewarmActors + QOS.peek 零分配 |
| `ca34b34` | 交互回执升级，灰天气按钮给原因 |
| `065165b` | 小字可读性 / toast 队列与 hint / 时段选中态 |
| `13a98fe` | 首帧预编译 / 竹叶分区合并 / 灯笼部件合并 |
| polish13 | `_presDirty` 隐患、sw v60、清理、文档 |

## 三、验证（本机，局部门禁，未跑全量 verify）
warmboot 8/8、feedback 14/14、wind-audit 26/26（默认档和 `WIND_QS=?lanternmerge=0` 两档）、season-demo 23/23、
smoke 57/57、pageerror 18/18、actor-replay 10/10、batch-plan-unit 5/5、draw-estimate、check、unit:core 358/358、
theme-tokens 9/9、touch-target 21/21、mobile-panel 68/68、guide 21/21、panel-icons 6/6。

## 四、留给下一轮
1. `wind-audit` 的 `findCord` 认的是最后一个匹配者，靠的是构建顺序 ⇒ 建议给吊绳起名，或者取最长的那根。
2. 开园后 15s 内 program 143 → 144，晚到的是哪个变体还没查（与合并开关无关）。
3. HOT-10 灯笼四件全合并（当前保留 cord）。
4. `layout-fingerprint` 未跑：竹叶 18 → 3 可能影响基线，下次跑全量时留意。
5. `prewarmActorProps` 编不到不在场人物下的道具（见注释）。
6. polish13 候选：窄屏面板分组折叠、按下态、`prefers-contrast`。
