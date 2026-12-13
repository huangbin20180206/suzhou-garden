# 项目约定（给 Claude 的常驻指令）

> 这页每次会话都会被加载，所以只写"能直接省 token / 防踩坑"的规则。
> 背景数字来自 2026-12-13 实测：按 4 字符 ≈ 1 token 估算。

## 读代码

- **默认不许整读大文件**（确需整读，先说明理由）。2026-12-13 实测：
  `src/16-actors.js` 6042 行 ≈ **96K token**、
  `src/11-loop.js` 2876 行 ≈ **53K**（2026-11-28 起音景在 `src/11d-sound.js`、明信片在 `src/11e-postcard.js`）、
  `index.html` 1285 行 ≈ 24K、`src/15d-carriage.js` 791 行 ≈ 12K。
  ⚠️ 这几个数字此前写着 4627 / 2452 / ≈17K / ≈12K，全部过期且**没有任何门在管** ——
  照旧数估会低报三成。要新数就跑 `wc -l <文件>`，别信任何文档里的行数。
- 取数顺序固定：`rg -n "<关键词>" <文件>` 拿行号 → `Read offset=行号 limit=80`。
  同一次会话里不要重复读同一段。
- 要看文件结构先跑 `tools/code-map.sh <文件>`：章节横幅 + 顶层符号 + 行号，比整读省一个量级。
  ⚠️ 该脚本要求 `rg` 在 PATH 里。在某些环境（如 Claude Code 的 bash）里 `rg` 只是 shell 函数、
  `command -v rg` 反而失败 ⇒ 脚本会立刻退出并只打印一行「需要 ripgrep（rg）」。
  遇到这种情况直接用 `rg -n` 手动取同样的两类行（章节横幅 `^\s*(/\* ═|// ──)`、顶层符号）。
- `docs/HANDOFF-*.md` 单篇 8~10K token，只读被问到的那个小节。

## 跑命令

- 一律截断：`| tail -n 5` / `| head -n 40`；**不要 `cat` 大文件**。
- `git diff --stat` 先看面，再 `git diff -- <单个文件>` 看细节；
  `git log` 用 `--oneline`，不要打印 `%b` 正文（一条提交正文就能上千 token）。
- 门禁只看结论：`node probe/xxx.mjs 2>&1 | grep -E '✗|ALL PASS|FAILED'`。
- `npm run check` 的尾部会列 58 个模块名，用 `| tail -n 2`。

## 验证

- 日常三连：`npm run check`（1s）→ `npm test`（≈2min）→ `npm run verify -- --changed`。
- 全量 `npm run verify` ≈90 分钟，**独占跑**，期间别开第二个工作区或别的浏览器任务
  （带时间阈值的门会报假红，见 docs/PARALLEL-WORKFLOW.md）。
- 能读一个数值就别截图：`window.__garden` 已有 `qualityState()` / `actorVisit()` /
  `loopErrors()` / `drawStats()` 等接口。必须截图时只截 1 张（一张约 1.5~2K token）。

## 并行

- 规矩见 `docs/PARALLEL-WORKFLOW.md`：改码 ≤2 条、只读调研 3~4 条、同一条验证链只跑一条。
- 两个会话不得同时改 `src/16-actors.js` 或 `probe/_actor-sim/baseline/*.json.gz`（二进制基线会冲）。

## 记录

- 一次性取证脚本放 `outputs/_diag/`（已 gitignore），命名 `<问题>-<日期>.mjs`，下次直接跑。
- "为什么这么改"写进代码注释（本项目惯例），不要重复写进对话。
