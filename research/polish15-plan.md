# polish15 · 收口（2026-12-09）

> **只跑局部门禁，不跑全量 verify。** 基线 `51004ee`。
> 原则：**不新增任何用户可见功能** —— 这一轮只做"把已有的钉住"。

## 0. 一句话诊断

功能不缺，缺的是**看住它们的门**：四条小白引导在 58 道门禁里零覆盖（因为都挂在
`if (PROBE_DRIVEN) return` 后面，而门禁恰恰就是 PROBE_DRIVEN）；跨模块字面量抄了 5 份；
一条阈值挂机 6 篇 HANDOFF 等拍板；两个探针会弄脏仓库 / 占死端口。
另有一个真缺陷：**窄屏手机看到的是键盘操作提示**。

立项证据：`docs/archive/EVIDENCE-2026-12-09.md`（第 0 步取证包，15 条技术债）。

## 1. 任务表

| # | 内容 | 级别 | 验收 |
|---|---|---|---|
| 1 | 窄屏 `#stats` 触屏文案（复用 `guideTouchUI()`，支持 `?touch=1/0`） | S · 真缺陷 | check / smoke |
| 2 | `VIEWER_ON`/`VIEWER_OFF`/`TODAY_KEY` 收进 `00c-ux`（原 4 份 JS + 1 处内联） | S | check + import-audit |
| 3 | `?hint=1` 旁路 + `probe/hint-guard.mjs`（覆盖首次提示 / 到访字幕 / 池水邀请） | M | hint-guard 11/11 |
| 4 | 题款节气 / 今日所遇字符串单测（抽 `termLineOf` / `todayEventsOf` 纯函数） | S | postcard-module-unit 7/7 |
| 5 | warmboot 阈值拍板（800 → 1200ms） | S | warmboot-guard 8/8 |
| 6 | `serve.mjs` 空闲退出 + `postcard-season-guard` 产物改临时目录 | S | 手工验证 |
| 7 | `import-audit` 假红（挂了很多轮） | S · 阻塞 | audit 两段全绿 |
| 8 | `_audit-selftest` 负例 D 失效（孤儿脚本，从未接入门禁） | S | audit 三段全绿，四条负例有牙 |

## 2. 不在本轮范围（有理由）

| 项 | 为什么不做 |
|---|---|
| `navigator.webdriver` 4 处裸判统一 | 有真实 import 环风险，收益低于改坏概率 |
| 主堂 / 凉亭改名 | 产品决策，牵动机位文字与截图水印 |
| 马厩 horse 子系统隐藏 | 有意保留，等新资产 |
| HOT-2/3/4/5 效率项 | 每条都要像素 A/B 预算，塞不进小轮次 |
| polish16「带走的东西」 | 是功能迭代，不是收口；另立批次 |

## 3. 门禁约束（先核过再改）

- `画质` 二字被 `feedback-guard` ③⑧ 与 `desktop-quality-guard` 断言 ⇒ 不动。
- `guide-guard` 断言「三步标题以 壹/贰/叁 开头」⇒ 引导文案不在本轮改。
- `mobile-panel-guard` 要求触屏引导文案含「方印」⇒ 不动引导文案。
- `hint-guard` 的**反向对照**很重要：`?hint=1` 若写成默认放行，M2/M5 会在每一道门禁里弹 toast，
  按文本数 toast 的门（feedback-guard）与按像素采样的门立刻假红。这一步不能省。

## 4. 执行结果

八项全部完成。门禁结果见 `docs/archive/HANDOFF-2026-12-09-polish15.md` 第三节与第六节。

## 5. 下一批

**polish16「带走的东西」**：今日所遇集齐 → 明信片盖印章 → 存图/分享。
改动集中在 `11c-ux` + `11e-postcard`，不碰 `16-actors.js`。
本轮的 `hint-guard` 与纯函数抽出正好给它的测试铺好路。
