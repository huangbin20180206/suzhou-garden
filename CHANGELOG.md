# 更新日志

格式参照 [Keep a Changelog](https://keepachangelog.com/zh-CN/1.1.0/)，版本号遵循[语义化版本](https://semver.org/lang/zh-CN/)。
默认画面或行为有变的条目都附逃生口（URL 开关）。详细的"为什么"写在代码注释和对应的 `docs/HANDOFF-*.md` 里。

## [1.2.0] - 2026-11-29

基线：origin/master `43dd4f4`（1.0.0）。本版在 1.1.0（polish3 + polish4）之上合入 polish5，详见 `docs/HANDOFF-2026-11-29-polish5.md`。
主题：能自动化的全部自动化——推送即跑 CI、打 tag 即发布、手机打开一个链接即自测。

### 新增
- 真机 / 真 GPU 一键自测页 `?selftest=1`（`&min=3` 缩短）：固定 夏 · 午 · 晴巡游 6 个机位约 10 分钟，
  采集设备 / GPU / DPR / 画质档、每分钟 p50 / p95、后段对前段的 p95 漂移（发热降频代理）、长任务、`__garden.health()`、
  GL 丢失、错误、内存；结束给中文结论与「复制报告」/「下载报告」。不加参数时不加载、零开销；零网络。
- `probe/perf-budget.mjs`：按 desktop-gpu / ios / android-low 由自测报告生成 / 检查 p95 预算；
  基线 `probe/_baseline/perf-budget.json` 先占位（`pending-device-data`，只提示不判红）。
- 发布流水线 `.github/workflows/release.yml`：推 `v*` tag（或手动）⇒ node 门 → build:prod → 部署 GitHub Pages → 发 Release（附 dist zip，说明取本文件）。
- 发版脚本 `tools/release.mjs`：校验 CHANGELOG 有段、package / lock 版本一致、工作区干净、tag 未占用，再打 tag。
- `docs/RELEASE.md`（Pages / 分支保护一次性设置 + gh 一键命令）、`docs/给本机AI的指令.md`。

### 变更
- CI：推送到任意分支即跑全部纯 node 门 + build:prod + 全部 **logic** 浏览器门（ubuntu + SwiftShader，6 分片并行）；
  **pixel** 类门（依赖 GPU 像素或本机基线）只在手动触发 / PR 打 `browser-gates` 标签时跑。
  每道门在 `probe/_gate-tags.mjs` 打 logic / pixel 标签（单测保证不漏）；红门输出 `::error` 注解，汇总表写进运行页摘要。
- verify-all：新增 `--tag=` / `--kind=` / `--shard=i/n`；`HARK_TIMEOUT_SCALE` 同比放大测量预算（缺省不变）。
- 探针 harness：新增 `scaleMs` / `TIMEOUT_SCALE`（`HARK_TIMEOUT_SCALE`），只放大"最多等多久"，不动判据。
- `context-restore-guard`：软渲染下改用 tier=low、静置 30 帧（SwiftShader 下 tier=high 开园 >12 分钟）；真 GPU 不变。
- sw.js 应用壳 v50 → v51（新增模块 `src/00e-selftest.js`）。

## [1.1.0] - 2026-11-29

基线：origin/master `43dd4f4`（1.0.0）。本版合入 polish3、polish4 两批，详见 `docs/HANDOFF-2026-11-28-polish3.md`、`docs/HANDOFF-2026-11-29-polish4.md`、`docs/QUALITY-AUDIT-2026-11-29.md`。

### polish4（2026-11-29）

#### 新增
- 运行时健康摘要 `__garden.health()`，生产只读快照里也有：
  - 内容：启动分段、近 10 秒帧时间 p50 / p95 / max、长任务数、WebGL 上下文丢失 / 恢复次数、未捕获错误 / Promise 拒绝 / 循环内错误计数。
  - 零网络上报；`?health=log` 时每 10 秒打一行到控制台。
- 移动端生命周期兜底（`?lifecycle=0` 关）：
  - 手指拖出画布后抬起，摇杆即释放；pagehide 释放按键与手指。
  - 地址栏收放不再打断摇杆。
  - 水面多指捏合不再误判为点按；pointercancel 统一清理。
- 浏览器门 `probe/mobile-lifecycle-guard.mjs`（只写、未跑），真机核对表 `docs/MOBILE-DEVICE-CHECKLIST.md`。
- 质量体检文档 `docs/QUALITY-AUDIT-2026-11-29.md`：23 条，附"初步工业级"核对清单。
- `CHANGELOG.md`。

#### 修复
- A-01：镜前雨丝改按屏幕风倾斜（世界风投到相机右向量），镜头转向后雨与树冠同向。逃生口 `?rainwind=0`。
- L-01：`?cdn=` / localStorage CDN 基址加白名单：只认 https（本机另认 localhost），不带凭据、query、hash；不合法时走本地。逃生口 `?cdnraw=1`。
- A-02 / L-02：冬季「电闪雷鸣」进入互斥矩阵，与「狂风暴雨」同一口径，分享 hash 不会再落到冬雷。逃生口 `?wxrule=legacy`。

#### 性能
- 莲蓬 S 弯茎实例化：5 根 TubeGeometry 合成 1 个 InstancedMesh，主 pass 与阴影 pass 各少 4 次 draw。`?instancing=0` 回旧路径。
- 泳龟和鸭子纳入视锥外 / 远处降频。`?animlod=0` 关。

#### 工程
- CI 重写：PR / push 跑全部纯 node 门、`npm run build:prod` 与 build-prod-unit。浏览器门改为手动或打 `browser-gates` 标签触发，复用 `verify:quick`。
- 探针静态服务器迁移第二至四批：PLAIN 类清零，分类表与 `probe/*.mjs` 一一对应。
- verify-all：SUITES 121 道、QUICK 37 道（新增 audit-fix-unit、health-unit）。

### polish3（2026-11-28）

#### 新增
- WebGL 上下文恢复协调者：PMREM、阴影、水面、后期、画布纹理逐类恢复。逃生口 `?ctxrestore=0`。配套浏览器门 context-restore-guard。
- 生产模块构建 `tools/build-prod.mjs`：src 逐模块 esbuild 压缩，保留 ESM 图，输出到 `dist/`。清单带 sha256，CACHE 名加构建哈希后缀。配套 build-prod-unit。
- 固定条件性能 A/B 脚本 `probe/perf-ab.mjs`（本机独占跑），配套统计单测。

#### 重构
- 拆大循环：音景移到 `src/11d-sound.js`，明信片队列移到 `src/11e-postcard.js`。

#### 工程
- 单元清单分组收口：`unit = core → light → actor`。漏登记、错组、未进 verify 都会报红。
- 探针静态服务器统一第一批：建分类表，8 个普通静态探针迁到公共 harness。

## [1.0.0] - origin/master `43dd4f4`

polish3 之前的全部历史，见 `docs/HANDOFF-*.md` 与 `docs/REVIEW-*.md`。
