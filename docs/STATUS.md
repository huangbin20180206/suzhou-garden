<!-- status: active · last-verified: 2026-12-17 · owner: Hark -->

# 现状 · STATUS（唯一活的一页）

> 这是「现在在哪」的唯一入口。历史交接与过期报告在 [`docs/archive/`](archive/)（只读）。
> 数字以命令输出为准；这里的门数口径由 `probe/docs-sentinel.mjs` 每次核对着真值源。

## 一句话

版本 **1.3.0**（`package.json`）。分支 `chore/governance-20261217`（基于 `fix/polish24b` `f4aa198`，**未提交**）：
治理第 1 周 —— 常驻契约 [AGENTS.md](../AGENTS.md)、文档哨兵、docs 归档、CI 去「假绿」。

## 基线（2026-12-17 本机实测）

| 命令 | 结果 |
|---|---|
| `npm run check` | PASS（75 个模块语法/入口） |
| `npm test`（`probe/smoke.mjs`，无头加载真页面） | ALL PASS（57 项，约 2 分钟） |
| `npm run -s unit:core` | 390 pass |
| `npm run -s unit:light` | 245 pass（新增/改后的 gate-tags-unit 等计入；ux-pure-unit 期望串已同步 147） |
| `npm run -s audit` | 全部 PASS |
| `node probe/gate-tags-unit.mjs` | pass（含隔离清单 / CI 不再吞红 / 隔离项呈现） |
| `node probe/gate-count-sync.mjs` | ALL PASS |
| `node probe/docs-sentinel.mjs` | ALL PASS（文档契约 + 变异自检） |
| `node probe/verify-all.mjs --kind=node` | 纯 node 门全部 ALL PASS（含新增 docs-sentinel） |

**门数真值**（真值源：`probe/verify-all.mjs` 的 `SUITES` / `QUICK`、`probe/_gate-tags.mjs`、磁盘 `probe/*.mjs` / `src/*.js`）：

- 全量 **147 道门**：纯 node 51 道 / 浏览器 logic 58 道 / 浏览器 pixel 38 道。
- 快门 `verify:quick` = **52 道**（新增 docs-sentinel，纯 node <1s）。
- 探针 227 个 .mjs；场景代码 75 个模块。
- 片尾工作量快照 `src/00c-ux.js` 的 `DEMO_STATS.gates` 已同步为 147。

## CI 现状（2026-12-17 起不再「假绿」）

`.github/workflows/ci.yml`：

| job | 何时跑 | 是否阻塞 | 说明 |
|---|---|---|---|
| `node-gates`（纯 node 门 + 生产构建） | push / PR / 手动 / 夜间 | **阻塞合并** | 唯一可信托管：eslint + unit 三组 + `verify-all --kind=node` + 台账/清单 + `build:prod`，约 3~5 分钟 |
| `browser-logic`（6 分片，ubuntu + SwiftShader 软渲染） | **仅夜间定时**（18:30 UTC）或手动勾选 `browsers` | 红就是红 | 已删除 `continue-on-error`；已知只在软渲染上红的门走下面的显式隔离清单 |
| `browser-pixel`（4 分片） | 手动勾选 `pixel` 或 PR 打 `browser-gates` 标签 | 仅参考 | 依赖真 GPU 像素/本机基线，正式验收以本机真 GPU 全量 `npm run verify` 为准 |

为什么改：2026-12-17 的 `fix/polish24b` 一轮（run `49977362605`）里，`browser-logic` 6 分片跑完 4 个、
**14 条门重跑仍红**，分片 5 停在 `npx playwright install --with-deps chromium`（退出 100，未跑任何门——基础设施问题，
不是门缺陷，**不入隔离清单**），分片 3/6 跑满 300 分钟被取消；而旧配置整组 `continue-on-error`，运行页是一片绿。
现在：push/PR 只留可信托管；浏览器 logic 门进夜间定时、红就是红；软渲染已知红列清单、**单列为 ⏸ 隔离**
（不计失败、也不算通过，汇总表与 `::warning` 注解都写明），到期自动失效照常判红。

### 已知红 / 软渲染隔离清单（真值源 `probe/_quarantine.mjs`，到期日 UTC 00:00 起失效）

全部：owner `Hark` · 到期 **2027-01-31** · 证据 run `49977362605`（`fix/polish24b`，2026-12-17）。

| 分片 | 门（`probe/…`） | 观测到的红 |
|---|---|---|
| 1 | `runtime-edge-guard.mjs` | 依赖恢复后错误加载层未按断言淡出/不拦点击 |
| 1 | `panel-fold-guard.mjs` | 桌面 8 行行高实测 46/29/29/29/29/29/29/29，与基线不符 |
| 1 | `flower-perch-guard.mjs` | H4 夏季需读到蜀葵花与茎，当前季节没有蜀葵花 |
| 1 | `season-demo-guard.mjs` | exit=2 超时（568s→593s） |
| 1 | `festival-lanterns-guard.mjs` | 关灯会后三批挂灯 count 未归 0（[48,24,44]，festivalShow=0.68） |
| 2 | `pageerror-guard.mjs` | exit=2：启动完成且零 pageerror 断言失败 |
| 2 | `walk-guard.mjs` | TimeoutError：自由行走超时 |
| 2 | `aa-progressive-guard.mjs` | exit=2（单次跑到 3600s 上限） |
| 2 | `birds-guard.mjs` | exit=2（单次跑到 3600s 上限） |
| 2 | `fixed-timestep-guard.mjs` | exit=2：waitForFunction 超时 |
| 4 | `guide-guard.mjs` | TimeoutError：首次引导超时（重跑 1038s 仍红） |
| 4 | `ripple-bounds.mjs` | exit=1：涟漪池域断言红 |
| 4 | `pwa-cache.mjs` | exit=1：PWA 离线缓存断言红 |
| 4 | `macaw-guard.mjs` | 采样不足 10 帧：flutter=2, preen=4, tail=0 |

> 顺带止血（2026-12-17）：`preload-manifest-sync` 的 G3 在本机曾红 —— `assets/` 里还躺着两份被 `.gitignore` 忽略的旧 GLB（`WillowTree.glb`、`TaihuRock.glb`，零引用、不参与发布）。门是反向扫磁盘、不看 gitignore，所以这是**本机残留**不是产品回归。已把两份副本移到 `outputs/_diag/deprecated-assets/`（不入库、可随时移回），G3 恢复绿；不要把它们放回 `assets/`。

**这些不是「已修」也不是「可以不管」**：它们只是不再被静默吞掉。处置口径：

- 修复顺序按「多看几眼」：先 `node probe/<门>.mjs` 本机真 GPU 单跑对照；若只在软渲染上红 ⇒ 在清单里写清原因、到期前重评；
  若本机也红 ⇒ 是产品回归，修产品。到期未续期/未修复 ⇒ 夜间定时照常判红。
- 续期只许改 `expires` 并在提交信息写明为什么；**不许把新红门加进来充当绿灯**（纯 node / pixel 门永远不许进隔离）。
- 排查回归：`VERIFY_NO_QUARANTINE=1 node probe/verify-all.mjs --tag=logic --kind=browser`（忽略隔离，清单里的红照常判红）。
- 隔离项若某次通过了：verify-all 不再列它，请顺手从清单删除并在这里勾掉。

## 下一步（只在这里更新，不再新增 HANDOFF）

1. **本周内**：修复/重评 14 条软渲染隔离项（优先 `pageerror-guard` / `walk-guard` / `pwa-cache` / `guide-guard` 这些「本机大概是绿」的）；
   在真 GPU 机器上跑一次 `npm run verify` 留档。CI 侧可在分支保护里只勾 `纯 node 门 + 生产构建`（见 `docs/RELEASE.md`）。
2. **2–4 周**：README 从 858 行瘦到 <300 行（总览 + 索引）；`CHANGELOG.md` 按版本分卷；债务看板（单文件/单函数超限清单）；
   把软渲染隔离项逐条修掉或改判为 pixel（机制本身不可靠的门不属于 logic）。
3. **5–8 周**：拆 `src/16-actors.js`（约 6 千行）、`src/11-loop.js` 等大文件；单文件软上限 800 / 硬上限 1500、单函数 120 行由门禁核对。

## 分支落后自检（开工前）

```powershell
git fetch origin
git rev-list --left-right --count HEAD...origin/master   # 左=领先，右=落后；右 > 0 先 rebase/merge 再开工
node probe/docs-sentinel.mjs --branch                      # 同一判断的机器版：只读本地 origin/master，不联网；落后即 exit 1
```

计划类/审计类文档里的临时工作分支（`hark/...`、`fix/polish24b` 等）是否还在、是否领先/落后，一律以上面命令的现时输出为准，不在文档里记分支状态。

## 文档地图（2026-12-17 起）

- 活文档（`docs/` 顶层，带 `status: active` 状态头）：本页 `STATUS.md`、[SCENE-GUIDE.md](SCENE-GUIDE.md)（写意边界）、
  [PARALLEL-WORKFLOW.md](PARALLEL-WORKFLOW.md)、[RELEASE.md](RELEASE.md)、[art-license.md](art-license.md)、
  [SHARE-2026-12-24.md](SHARE-2026-12-24.md)。
- 归档（`docs/archive/`，`archived`/`superseded`，只读）：29 篇 `HANDOFF-*.md` + 14 篇历史评审/审计/计划/清单/规格
  （`REVIEW-*`、`QUALITY-AUDIT-*`、`EVIDENCE-*`、`gate-map-*`、`refactor-plan-*`、`constraints-and-upgrades`、
  `characters-asset-spec`、`guest-visit-choreography`、`desktop-optimization-audit-*`、`MOBILE-DEVICE-CHECKLIST`、
  `real-device-acceptance-checklist`、`给本机AI的指令`（superseded：手工发布步骤已被 `RELEASE.md` 取代））。
- 证据（豁免状态头，不是说明文档）：`docs/gate-evidence/`；配图：`docs/cover.jpg`、`docs/night.jpg`、`docs/pond.jpg`、`docs/school.jpg`。
- 契约与总览：[AGENTS.md](../AGENTS.md)（唯一常驻规则）、[README.md](../README.md)（总览）、[CHANGELOG.md](../CHANGELOG.md)。
