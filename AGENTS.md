# AGENTS.md · 苏州园林项目操作契约

> 本文件是本仓库**唯一常驻工程规则**（Codex / Claude / Gemini / 其它 AI 与人类协作者通用）。
> `CLAUDE.md` 只是指向这里的薄壳；`.monkeycode/MEMORY.md` 只记对话格式偏好，不承载工程规则。
> 规则要可执行、可检查：数字给命令不手写；违反靠门禁抓、靠评审拦。
> 本文件上限 **200 行**，由 `probe/docs-sentinel.mjs` 机器核对。

## 0. 一分钟认识项目

浏览器端 3D 写意苏州园林（拙政园远香堂对景）：纯静态站点、无后端，three.js 打包在本地 `vendor.js`（零 CDN）。
- `index.html` 是壳；页面唯一模块入口 `src/main.js`；`src/` 按原节号命名的场景/系统模块；`vendor.js` 是打包产物。
- `sw.js` 是 Service Worker（PWA 离线：代码类 network-first、资产类 cache-first）；`assets/` 是 5 个 GLB 与懒加载音效。
- `probe/` 探针：门禁 / 单元 / 审计 / 样张 / 诊断；`tools/` 构建与生成脚本；`docs/` 说明与证据；`outputs/` 本地产物（**不入库**）。
- 当前版本、基线、已知红门、下一步只看 [docs/STATUS.md](docs/STATUS.md)。历史交接与过期报告在 `docs/archive/`（只读）。

## 1. 开工前五件套（缺一不可）

1. **对齐远端**：`git fetch origin`；`git rev-list --left-right --count HEAD...origin/master` 看领先/落后。落后就先 rebase/merge 最新 `origin/master` 再开工；**禁止基于陈旧本地分支开工**。网络失败如实报一句，不假装对齐。
2. **读契约**：读本文件与 `docs/STATUS.md`（当前真实状态）。
3. **确认基线**：首次或 `node_modules` 缺 eslint 时先 `npm ci --include=dev`（本机 npm 配了 `omit=dev`，普通 install 会跳过 devDependencies，`check` 会明确报缺 eslint）；然后 `npm run check`（约 1 秒）。红了先报，不带红开工。
4. **看 CI 与已知红门**：`gh run list --limit 3`、`gh run view <id>` 或直接读 `docs/STATUS.md`。CI 绿 ≠ 浏览器门全过（见 §4）。
5. **报一句要动的文件 + 验证路径**：改什么、为什么、跑哪些门/单测。之后才动手。

## 2. 读取纪律

- **默认不整读大文件**。历史大块：`src/16-actors.js`、`src/11-loop.js`、`src/08b-figures.js`、`src/12-env.js`。行数/体积取实时值（`(Get-Content <文件>).Count` 或 `wc -l`），不信文档里的旧数。
- 固定顺序：先 `tools/code-map.sh <文件>` 看章节横幅 + 顶层符号（需要 `rg` 在 PATH；没有就用 grep 工具匹配 `^\s*(/\* ═|// ──)` 与顶层 `function/const/class/export`）→ `grep -n "<关键词>" <文件>` 拿行号 → `read offset=行号 limit=80`。同一会话不重复读同一段。
- 命令输出一律截断/过滤：`| tail -n 15`、`Select-String`、`| head -n 40`；不 `cat` 大文件。
- `git diff --stat` 先看面，再看单文件；`git log --oneline`，不打印 `%b` 正文。
- 门禁只看结论行（`ALL PASS` / `FAILED` / `PASS` / `✗`），不把整段日志灌进上下文。
- 文档先看 [README.md](README.md)（总览）与 [docs/STATUS.md](docs/STATUS.md)（现状）；`docs/archive/` 是历史只读区，里面的数字/结论不代表现在，只用来查"当时为什么这么改"。

## 3. 改动纪律

- **一次只做一类变更**；不顺手重构无关代码；不删除或弱化测试/探针/基线；不降低阈值、不改标注、不加 `.only`、不跳过。为了变绿而放水，一律按事故处理。
- **红门先定性**：真回归就修产品；环境/软渲染/测量预算问题记入 `docs/STATUS.md`（附到期日）。不得用 `continue-on-error`、注释断言、改判据把红伪装成绿。
- **改代码必须同次更新**：受影响的 README / `docs/STATUS.md` / [CHANGELOG.md](CHANGELOG.md)（写在 `[Unreleased]` 下：干成了什么、为什么、怎么验）。
- **数字不手写**：门数、快门数、探针数、模块数、三层分布只写在真值源里，文档引用由门禁核对：

  | 量 | 唯一真值源 | 谁核对 |
  |---|---|---|
  | 全量门数 / 分层 | `probe/verify-all.mjs` 的 `SUITES` + `probe/_gate-tags.mjs` | `gate-count-sync`、`gate-tags-unit`、`docs-sentinel` |
  | 快门数 | `verify-all.mjs` 的 `QUICK` | `gate-count-sync`、`docs-sentinel` |
  | 探针文件数 / 模块数 | 磁盘 `probe/*.mjs`、`src/*.js` | `gate-count-sync`、`docs-sentinel` |
  | 片尾工作量快照 | `src/00c-ux.js` `DEMO_STATS` | `gate-count-sync` C8 + `ux-pure-unit` |
  | 其它即时数字 | 给命令，不抄结果 | 评审 |

- **新增/删除一道门**是同一个原子动作，按序做完：
  1. 写 `probe/<name>.mjs`（自带可证伪的判据；红门必须 `process.exit(1)` 并打 `✗ …`）；
  2. 登记 `probe/verify-all.mjs` 的 `SUITES`；若单门 ≤1 分钟且覆盖面广，同时进 `QUICK`；
  3. 在 `probe/_gate-tags.mjs` 的 `GATE_TAGS` 补一行：纯 node → `N()`，浏览器 logic → `L()`，像素/GPU 基线/墙钟 → `P()`；**拿不准标 pixel**；
  4. 若用了 `node:test`：按命名规则放进 `package.json` 的 `unit:core` / `unit:light`（`unit:actor` 只放人物 loader 组），`unit-inventory-unit` 会核对；
  5. 同步全部派生数字：README 的全量/快门/探针/模块/三层数字、`src/00c-ux.js` 的 `DEMO_STATS.gates`、`probe/ux-pure-unit.mjs` 片尾期望串、`docs/STATUS.md`；
  6. 跑 `node probe/gate-tags-unit.mjs`、`node probe/gate-count-sync.mjs`、`node probe/docs-sentinel.mjs`、`npm run -s unit:light`，全绿才算登记完。
- **生成物不手改**：`vendor.js`（`npm run build:vendor`）、`dist/`（`npm run build:prod`）、模块/资产清单（`tools/gen-*.mjs`）、`probe/_actor-sim/baseline/*.json.gz`（只按文档重录）。`outputs/`、`node_modules/`、`dist/` 不入库。
- **一次性脚本**放 `outputs/_diag/<问题>-<日期>.mjs`（已 gitignore），不落在 `probe/` 根；历史归档在 `probe/_attic/`，不入库。
- 资产：`assets/` 的 GLB 为 AI 生成并登记在 [docs/art-license.md](docs/art-license.md)。`WillowTree.glb` / `TaihuRock.glb` 已弃用零引用：**不要把它们放回 `assets/`** —— `preload-manifest-sync` 的 G3 反向扫磁盘会把未登记文件判红（已 gitignore ≠ 门会忽略）。本机旧副本 2026-12-17 已移到 `outputs/_diag/deprecated-assets/`（不入库）。

## 4. 验证纪律

- **日常三连**：`npm run check` → `npm test`（`probe/smoke.mjs`，无头加载真页面，约 2 分钟）→ `npm run verify -- --changed`（按改动挑门；`--changed-why` 只打印会跑哪些门，不执行）。
- 推前 / 纯 node 改动：`npm run -s unit`（core → light → actor）、`npm run -s audit`、`node probe/verify-all.mjs --kind=node` 必须全绿，用 `docs-sentinel` 与 `gate-count-sync` 自证文档没漂。
- `npm run verify:quick` 是快兜底；`npm run verify` 是全量，历史实测约 90 分钟，**独占跑**：期间不开第二个工作区、不并行其它浏览器任务（带时间阈值的门会报假红）。单门复核用 `node probe/verify-all.mjs --gates=<子串>`，匹配不到会响亮报错。
- **观感 / 几何 / 时序改动**必须给可复现判据：探针断言、数值（`window.__garden` 的 `qualityState()` / `drawStats()` / `loopErrors()` / `actorVisit()`）或受控截图对比；拿不准、没跑就说"未验证"，不编造"应该没问题"。证据进 `docs/gate-evidence/` 或本地产物 `outputs/_diag/`。
- **测试期望值跟代码同步**是唯一允许改测试的场合（行为有意变更），且必须同次说明原因；顺手放宽期望值不允许。
- **CI 现状（2026-12-17 起）**：`.github/workflows/ci.yml` 的 `node-gates`（纯 node 门 + 构建）是 push / PR 上**唯一阻塞合并的可信托管**。`browser-logic`（Ubuntu + SwiftShader 软渲染，6 分片）只在**夜间定时（18:30 UTC）或手动勾选 `browsers`** 时跑，**没有 `continue-on-error`**：红就是红。已知只在软渲染上红的门列在 `probe/_quarantine.mjs`（每条带 owner / 到期日 / run 证据；只在失败分支生效），`verify-all` 把它们单列为 **⏸ 隔离**——不计失败、**也不算通过**，到期（UTC 到期日 00:00）自动失效照常判红；`VERIFY_NO_QUARANTINE=1` 可整体忽略隔离。纯 node 与 pixel 门永远不许进隔离；基础设施失败（如装 Chromium 失败）也不进。**push 上 CI 变绿只说明纯 node 门过了；正式验收以本机真 GPU 全量结果为准。** `browser-pixel` 仅手动/打标触发。隔离名单、到期日与下一步只记在 `docs/STATUS.md`。

## 5. 记录纪律

- **为什么这么改**写进代码注释（本仓库惯例，注释写"为什么"不写流水账）；**改了什么、怎么验**写提交信息与 CHANGELOG；**下一步/当前现状**只更新 `docs/STATUS.md` 的那一段，**不再新增第 30 篇 HANDOFF**。
- **文档状态头**：`docs/` 下每篇说明文档（`docs/gate-evidence/` 证据目录除外）第一行必须是
  `<!-- status: active · last-verified: YYYY-MM-DD · owner: NAME -->`
  - `active`：只在 `docs/` 顶层，表示仍在维护的现行文档（改了相关内容要同次更新 `last-verified`）；
  - `superseded` / `archived`：只能放在 `docs/archive/`；过期或纯历史快照就移过去，正文不改写历史，只在顶部保留状态头并更新引用它的活链接。
- 状态头、归档位置、活文档里的门数类数字与 `docs/….md` 链接由 `probe/docs-sentinel.mjs` 核对（纯 node，<1s，已在 `verify-all` 与 `verify:quick`）。加了状态头或归档后，活文档里指向它的链接要同次改到 `docs/archive/…`。开工前可用 `node probe/docs-sentinel.mjs --branch` 做分支落后自检（只读本地 `origin/master`，不联网）。

## 6. 并行与资源纪律

- 规矩见 [docs/PARALLEL-WORKFLOW.md](docs/PARALLEL-WORKFLOW.md)：同一工作树同时最多 2 条写任务（改互不重叠文件）、只读调研 3~4 条；**同一条验证链同时只跑一条**；长任务放后台读日志，不轮询。
- 已知红门隔离清单 `probe/_quarantine.mjs` 与 `probe/_gate-tags.mjs`、`.github/workflows/ci.yml` 由 `gate-tags-unit` 核对（只收 logic 浏览器门、条目齐全、到期失效、CI 不再整组吞红）；改隔离清单或 CI 后必跑它。
- 两个会话不得同时改 `src/16-actors.js` 或 `probe/_actor-sim/baseline/*.json.gz`（二进制基线无法手合并）。多人/多 agent 用 `tools/task-worktree.sh` 开独立 worktree；用完的 worktree、临时分支、`_wt_*` 目录必须清理。
- 不新建全局变量/全局函数；调试句柄只加在约定位置并标 `debug-only`；随机性走统一 RNG（`mulberry32` 等），确定性路径禁止随手 `Math.random()`，顶层构建不得消耗全局随机流。
- 未获用户明确要求，不 `git commit`、不 `git push`、不打 tag、不发布；发布流程见 [docs/RELEASE.md](docs/RELEASE.md)（版本号 / CHANGELOG / `tools/release.mjs` / tag 触发 release.yml）。
- 修改 `sw.js` 或任何 cache-first 成员（资产、`docs/cover.jpg`、图标等）按 `sw.js` 头注释评估是否 bump `CACHE`；发布由 `tools/release.mjs` 校验。
