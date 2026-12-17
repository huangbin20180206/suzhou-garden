<!-- status: archived · last-verified: 2026-12-17 · owner: Hark -->

# HANDOFF 2026-11-29 · polish5（v1.2.0）

基于 hark/polish4（bd4654b），相对 origin/master 43dd4f4 共 34 个提交（含 polish3 8 + polish4 17 + 本批 9）。只在沙箱本地，未推送。
**导入与发布：照 `docs/给本机AI的指令.md` 一步步做。**

## 本批提交
- 1fb48c0 CI：推送即跑纯 node 门 + build:prod + 全部 logic 浏览器门（6 分片，SwiftShader）；pixel 门手动 / PR 标签 `browser-gates`。`probe/_gate-tags.mjs` 每道门标 logic/pixel（单测防漏），`probe/_ci-report.mjs` 红门 `::error` 注解 + STEP_SUMMARY 中文表。verify-all 新增 `--tag/--kind/--shard`。
- b3dd4ca 发布：`.github/workflows/release.yml`（v* tag 或手动 → node 门 → build:prod → Pages → gh release），`tools/release.mjs`（校验 CHANGELOG/版本/工作区后打 tag）+ 单测，`docs/RELEASE.md`（Pages、github-pages 环境、分支保护一次性设置 + gh api 命令）。
- 7394f2d 自测页 `?selftest=1`（`src/00e-selftest.js`，仅带参数时动态加载，零网络；`&min=3` 缩短）：设备/GPU/DPR/画质、每分钟 p50/p95、发热漂移、长任务、health()、GL 丢失、错误、内存；结束「复制报告」「下载报告」。`probe/perf-budget.mjs` 按 desktop-gpu/ios/android-low 生成/检查 p95 预算，基线 `probe/_baseline/perf-budget.json` 现为 pending-device-data（只提示不判红）。sw v51。
- 4f1b2f7 SwiftShader 校准：harness 读 `HARK_TIMEOUT_SCALE` 只放大等待上限；context-restore 软渲染下用 tier=low（低档本无反射，免检反射）。
- bcef34d mobile-lifecycle-guard 软渲染下 DPR=1（真 GPU 判据不变）。
- 1afac5e / 6e36e91 v1.2.0：CHANGELOG + `docs/给本机AI的指令.md`。
- 4d20ef1 自测模块局部变量改名，修 import-audit 误报。

门数 125（quick 41）。

## 沙箱实跑（SwiftShader，无 GPU）
| 门 | 结果 |
|---|---|
| context-restore-guard | 校准后：基线 2/2、第 1 轮恢复 9/9 通过；第 2 轮与逃生口段被 20 分钟作业上限截断，未跑完 |
| mobile-lifecycle-guard | 前提 2 项通过；DPR3 下单帧 >10s 被截断，已改 DPR=1，未复跑 |
| smoke / pageerror / gl-warning / pwa-cache | 未跑（沙箱太慢）；等待上限已缩放 |
沙箱软渲染比真 GPU 慢一个数量级，全量浏览器门交给 GitHub Actions（推送后自动跑 logic 门）。

## node 门（4d20ef1）
eslint 0；unit 305 + 193 + 17 全过；check、import-audit、gate-count-sync、preload-manifest-sync、draw-estimate --check、gen-module-manifest --check、build:prod、build-prod-unit 全 PASS。

## Kyle 要做的
1. 把 zip 交给本机 AI，照 `docs/给本机AI的指令.md` 执行（导入 → push → 等 CI → 绿则合 master → 一次性设 Pages/分支保护 → 打 v1.2.0）。
2. 拿到 Pages 地址后，手机和电脑各打开 `<Pages 地址>?selftest=1`，等 10 分钟，点「复制报告」发给 Hark。Hark 用报告定 p95 预算基线。
3. CI 若有红门：把 Actions 页面的汇总表截图或文字发给 Hark。

## 仍需人眼
沿用 polish4：S 弯茎（对比 `?instancing=0`）、雨中转一圈雨丝与树冠同向、龟/鸭不跳位；明信片三种导出；上下文恢复后水面/阴影/环境回来。

## 未做
真机数据（等自测报告）、帧时间预算门转正（等基线）、context-restore / mobile-lifecycle 在真 GPU 上的完整一轮（CI 或本机）。
