<!-- status: archived · last-verified: 2026-12-17 · owner: Hark -->

# HANDOFF 2026-12-09 · polish15「收口」

> 批次迭代。主题是**不新增功能，把已有的钉住**。立项依据见 `docs/EVIDENCE-2026-12-09.md`。

## 一、一句话版

七件"一直挂着没人认领"的事，本轮全部了结：一个真缺陷（窄屏操作提示教人做不到的事）、
一处挂了很多轮的红门（`import-audit` 假红）、四条零覆盖的引导（新增 `hint-guard`）、
一条跨 6 篇 HANDOFF 未拍板的阈值（warmboot 800 → 1200ms）、两处"跑门禁会弄脏仓库/占死端口"的开发体验问题。

## 二、提交

| 文件 | 内容 |
|---|---|
| `src/11-loop.js` | ① `#stats` 触屏文案分支（复用 `guideTouchUI()`）；② `VIEWER_OFF` 改为从 00c-ux 取；③ 池水邀请接入 `?hint=1` |
| `src/00c-ux.js` | 新增 `VIEWER_ON` / `VIEWER_OFF` / `TODAY_KEY` / `HINT_FORCE` / `HINT_SHOT_MS` |
| `src/11c-ux.js` | 删掉本地 `VIEWER_ON` / `TODAY_KEY`；M2/M5/M3 三处闸口接入 `?hint=1`；M2 超时改用常量 |
| `src/11e-postcard.js` | 删掉本地 `VIEWER_ON` / `TODAY_KEY`；抽出 `termLineOf()` / `todayEventsOf()` 纯函数 |
| `src/12-env.js` | `VIEWER_OFF_ENV` 改为从 00c-ux 取 |
| `probe/_codeonly.mjs` | `localBindings()` 支持逗号多声明（修 import-audit 假红的根因） |
| `probe/codeonly-unit.mjs` | +5 条断言钉住逗号多声明（含两条"不许误收"的反向） |
| `probe/import-audit.mjs` | **没改** —— 根因在 `_codeonly.mjs`，改那一处即可 |
| `probe/hint-guard.mjs`（新增） | 11 项：4 条源码静态存在性 + M2/M5 实测落键 + 反向对照 + `?viewer=0` 优先级 |
| `probe/verify-all.mjs` / `_gate-tags.mjs` / `_static-inventory.mjs` | 登记新门禁（logic / NATIVE） |
| `probe/postcard-module-unit.mjs` | 修掉从 polish14 起就红的「叶子模块不得 import」；+2 条题款/今日所遇字符串断言 |
| `probe/warmboot-guard.mjs` | `FIRST_BUDGET` 800 → 1200ms（含理由注释与实测读数） |
| `probe/serve.mjs` | 空闲退出（默认 30 分钟，`SERVE_IDLE` 可调） |
| `probe/postcard-season-guard.mjs` | 产物改落 `outputs/_diag/`，不再改写入库的归档图 |
| `README.md` | warmboot 阈值与实测读数同步 |
| `CHANGELOG.md` | 本条目 |

## 三、验证（局部门禁，未跑全量 verify）

| 门 | 结果 |
|---|---|
| `npm run check` | PASS（72 模块） |
| `npm run audit` | **两段都 PASS**（import-audit 由红转绿） |
| `npm run unit:core` | 358/358 |
| `npm run unit:light` | 234/234 |
| `npm run unit:actor` | 全过 |
| `npm test`（smoke） | 57/57 |
| `node probe/hint-guard.mjs` | 11/11（新增） |
| `node probe/warmboot-guard.mjs` | 8/8，首帧 740ms / 档位 low / 预算 2400ms |
| `node probe/codeonly-unit.mjs` | 全过（含 5 条新断言） |
| `node probe/postcard-module-unit.mjs` | 7/7 |

## 四、几个值得记的判断

### 4.1 import-audit 是**假红**，不是真缺陷

`11c-ux.js` 里 `let lastPhase = null, actorVisit = null;` —— `actorVisit` 是本地变量，
它的值来自动态 `import('./16-actors.js')`。而 `localBindings()` 的正则
`/\b(?:const|let|var)\s+([A-Za-z_$][\w$]*)/g` **只收逗号声明的第一个名字**。
于是 `actorVisit` 既不在 `top` 也不在 `loc`，被判成"用了别人导出的同名符号却没 import"。

修在 `_codeonly.mjs` 而不是给 import-audit 打白名单 —— 这是共用语法判定的真缺口，
`check`、`import-audit`、`_extract-section` 三个调用方同时受益。
新增的匹配只认 `名字 =` 形态，避开 `f(a, b)` 的实参被误收（有反向断言）。

### 4.2 hint-guard 为什么用 localStorage 键而不是 toast 文本

toast 只活 3.2 秒，轮询容易在显示窗口之外采样。四条引导各自写了一个持久键
（`garden.hint.shot.v1` / `garden.hint.sound.v1` 等），这是它们自己留下的证据，比截图可靠。

### 4.3 池水邀请只做静态断言

它挂在开场运镜结束之后（~18s），而运镜/引导/提示互相抢时序 —— 在门禁里跑满 18 秒去等一条 toast
不划算。所以 `hint-guard` 对 ④ 只做源码存在性断言（`VIEWER_OFF || (PROBE_DRIVEN && !HINT_FORCE)`），
运行期实测交给 M2/M5 那两条（同一套旁路机制）。

### 4.4 warmboot 阈值：为什么是 1200 而不是 850 或 1000

这条判据的目的是「暖编译有没有失效」，不是「机器抖了几十毫秒」：
- 真失效 → 首帧 7.3~9.1s（负例自检 `NEG_FLOOR=3000` 按这个比例立的）
- 真生效 → 独显 75~90ms，本机 Iris Xe 实测 740ms

历次实测：`878e543` 857ms、polish11 853ms、本轮 740ms。**全部落在 740~860 之间**，
而 800ms 就卡在这个带宽中央 —— 那不是门禁有牙，是门禁在量噪声。
1200ms 对 7.3s 仍有 6× 余量、对 740ms 留 60% 余量，两边都够。

## 五、留给下一轮

1. ~~`probe/_audit-selftest.mjs` 的负例 D 失效~~ —— **本轮已修**，见下方第六节。
2. **`layout-fingerprint` 未重跑**（polish12 挂的）：竹叶 18 → 3 是合批，可能影响基线。
   上次改动后有没有重标，需要跑一次全量确认。
3. **warmboot 的 853ms 读数**是 mid 档还是 low 档，历史记录没写清。
   本轮实测是 low（Iris Xe，预算 2400）。如果那台机器判的是 mid，则 1200ms 正好覆盖它。
4. **`?hint=1` 目前只有 hint-guard 用**。如果以后有门禁要数 toast，记得先确认它们没被这条旁路污染。
5. **polish16「带走的东西」尚未开工**：今日所遇集齐 → 明信片盖印章 → 存图/分享。
   改动集中在 `11c-ux` + `11e-postcard`，不碰 `16-actors.js`。

## 六、追加：负例 D 修复（同日）

**问题**：`_audit-selftest.mjs` 打印「自检：没找到 createWalk 签名片段（代码已变？）」，负例 D 从此没跑过。

**两个根因，一个是表层一个是根本**：

1. **表层**：负例 D 写死了整条签名串 `export function createWalk({ camera, controls, world, canvas, groundHeight, insidePond, stop }) {`，
   而 `11a-walk.js` 后来又加了 `escapeFirst = null, lifecycle = LIFECYCLE.on` 两个默认参数 ⇒ 匹配不上。
   修法：改成从源码按正则现取签名 `/export function createWalk\(\{[^}]*\}\)\s*\{/`，
   签名再增删参数自动跟着走。断言的成功条件也从「断言死了的 `world`/`camera`」
   放宽成「11a-walk 被报任何一条缺 import」—— 哪些名字悬空取决于参数顺序，断言死名字会让自检跟着源码漂移。
2. **根本**：这个脚本**从来没被任何门禁调用过**。`rg "_audit-selftest" probe/ package.json` 只有它自己的头部注释。
   所以它失效了整整一批都没人知道。修法：接进 `npm run audit`（第三段）。
3. **顺带修掉的风险**：旧版**直接往真 `src/` 写坏代码再靠 `finally` 还原**。
   中途被 Ctrl+C / 超时 / 停电，`src/11-loop.js` 或 `src/11a-walk.js` 就留在损坏状态，
   后续每道门都跟着炸，现象看起来像"门禁坏了"而不是"自检没还原"。
   现在：`import-audit` 支持 `IMPORT_AUDIT_ROOT=<dir>` 换根目录，自检把 `index.html` + `src/` 复制到系统临时目录，
   只在副本里注入错误 —— **对真仓库零写入**。

**验证**：
- 四条负例全绿、退出码 0、临时目录自动清理。
- 换根模式做了反向验证：在副本里删掉 `preloadPhase` 的 import，`IMPORT_AUDIT_ROOT=<副本>` 跑 audit
  ⇒ 退出码 1、准确报出 `11-loop.js 用到 preloadPhase（13-preload.js 导出）但没 import`。
- 真仓库 `src/11a-walk.js` 全程无改动（`git diff` 空）。

**`npm run audit` 现在是三段**：`import-audit` → `mat-key-guard` → `_audit-selftest`。
