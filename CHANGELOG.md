# 更新日志

格式参照 [Keep a Changelog](https://keepachangelog.com/zh-CN/1.1.0/)，版本号遵循[语义化版本](https://semver.org/lang/zh-CN/)。
默认画面或行为有变的条目都附逃生口（URL 开关）。详细的"为什么"写在代码注释和对应的 `docs/archive/HANDOFF-*.md` 里。

## 2026-12-14 · polish22b：园签门禁 yuanqian-guard（第 146 道门）

- 新增 `probe/yuanqian-guard.mjs`（浏览器 · logic，`?yq=1` 强制挂园签）：Y1 六入口在场；Y2 六张卡每枚代理都找得到原面板按钮；Y3 点园签「冬」⇒ 原面板与园签同亮；Y4 冬季「狂风暴雨」置灰回读；Y5 园图点马厩 ⇒ camFlyState 起飞→落地、位移 > 1m（按仿真秒等，不按墙钟）；Y6 导赏一键 ⇒ 演示开、园签让位、停后回来；Y7 桌面入口零遮挡；Y8 窄屏原面板展开让位；Y11 `?panel=classic` 不挂；Y12 零 pageerror。
- 自检（负例真能红）：Y9 改掉原面板「冬」的 data-v ⇒ Y2 判据报 missing；Y10 注入遮挡物 ⇒ Y7 判据报红。量的对象：代理选择器能否解析到 `#env` 内原按钮、`elementFromPoint` 命中是否为园签自身。
- 登记：`_gate-tags`（logic）、`_static-inventory`、`verify-all` SUITES；README 门数 146、logic 58、探针 225 个；SHARE 文档 146 道。沙箱实跑 12/12 PASS。只动门禁，不动产品代码，sw.js 仍 v72。
- 本次复核修正：园图池形与水纹补齐世界 z=3 平移；新增 Y13 池心对齐断言。光阴阴影节流重复启用时保留累计计时，并新增回归测试。

### 分卷

- 未发布早期条目（滚动窗口外）：[2026-12 上半](docs/archive/CHANGELOG-2026-12.md)
- 已发布的旧版：[1.1.0 及更早（含 1.0.0）](docs/archive/CHANGELOG-1.1.0-and-older.md)

## [Unreleased]

### 2026-12-18 · 硬化批次二十六：`08m-figure-makers`（共享状态 + 站姿人物工厂 506 行搬家，`08b-figures` 1297 → 795 行，**≤800 已还清并销账**）

- **`src/08b-figures.js` 1297 → 795 行（−502）**：把原 L22–L104（83 行：`jr`/`WR` 两条布局流注释与声明、人物造型与服色注释、`FIG_HAIR`、`FIG_PALETTE`）与原 L117–L539（423 行：`export const figures = []` + `makeScholar` 422 行）逐行原文搬去新模块 `src/08m-figure-makers.js`（516 行 = 头注释 4 + import 5 + 空行 1 + 原文 506），原文 6 处 `export` 原样保留，一行未改。**模块债 4 → 3**，`08b-figures.js` 首次降到 ≤800 行，从软限台账销账（还清第 19 笔）。
- **为什么这样切、依赖方向**：新模块只吃 `THREE`（vendor）、`mesh`（03-factory）、`groundHeight`（05-water）、`TAU`/`mulberry32`（00-config）与 `08k-figure-dress` 的 10 名绑定（`figMat`/`figSilk`/`addHemFlutter`/`figSkinMat`/`figFaceMatA`/`figFaceMatC`/`figClothTexture`/`FIG_EW`/`FIG_ED`/`profR`，`figFaceMatC` 虽未在本模块用但同批 import 保留原文）；**不 import `08b`**，`08b-figures.js` 单向 import 本模块 ⇒ 无环。
- **`08b-figures.js` 回写**：新头注释 +2 行；`00-config` import 由 `{ TAU, mulberry32, LADY_SCHEDULE }` 改为 `{ TAU, LADY_SCHEDULE }`（`mulberry32` 已无用处；`TAU` 仍被 `makeChildScholar`/`makeSeatedScholar` 用）；在 08k import 行之后插入 `import { jr, WR, figures, FIG_HAIR, FIG_PALETTE, makeScholar } from './08m-figure-makers.js';` 与 `export { jr, WR, figures, FIG_HAIR, FIG_PALETTE, makeScholar };` 两行——原样转出同一绑定，`08-assemble.js` / `08l-figure-watchers.js` / `16d-actor-finish.js` / `main.js` 的 import 与全部调用点零改动；`buildFigures()` 仍留 08b、仍由 `08-assemble` 在 `buildFigures();` 原位调用，`jr()` 次数与次序不变（`jr` 仍是 `mulberry32(20260924)` 那一枚对象）；`PAV_FLOOR_Y`、`GROOM_ARM`、`_gfT`、马倌喂料簇、`attachWalker`/`walkAt`/`driveWalkers`、`makeChildScholar`（120 行）、`makeSeatedScholar`（270 行）与 `buildFigures` 暂留 08b。
- **台账只降**：`probe/module-size-guard.mjs` 删去 `'08b-figures.js': 1297` 模块行（≤800 销账）；函数键 `'08b-figures.js :: makeScholar': 422` 改归属 `'08m-figure-makers.js :: makeScholar': 422`（函数体未改、冻结值不变）；函数债仍 63 个；模块债 3 个（全是硬限）。
- **数字同步**：模块 100 → 101（`src/08m-figure-makers.js` 入 `sw.js` `MODULES`，`tools/gen-module-manifest.mjs --write` → 101 件）；`CACHE` 桶 `suzhou-garden-v98` → `v99`；`srcLines` 51223 → 51237（实测 101 个 src 文件 `\n` 总数）；README / VERIFICATION / STRUCTURE（+08m 行）/ STATUS / CHANGELOG / DEBT 证据行（批二十六）与 00c-ux `DEMO_STATS.srcLines` 由 `outputs/_diag/sync-makerssplit-docs-20261218.mjs` 与 `outputs/_diag/patch-debt-evidence-batch26-20261218.mjs` 同步。
- **怎么验的**：`module-size-guard` ALL PASS（G1 硬限 3 个不增 / G2 超软限 3 个模块全部在台账内且未增长 / G3 63 个函数全部入账且未增长 / G4 台账 3 条 / G5 硬限 3 个待拆 / 8 自检）；`import-audit` PASS（src 101 模块）；`npm run -s check` PASS（101 模块，no-undef 0 错，sw 应用壳 v99）；`npx eslint .` exit 0；`audit-fix-unit` 33/33 pass（`addHemFlutter(robe,0.55)` 与 `figSilk(P.robe,0.92)` 在 08m 的 makeScholar 里、`addHemFlutter(robe,0.42)` 仍在 08b 的 makeChildScholar 里——只换读源、断言未改）；`sw-module-unit` 5 pass；`gate-tags-unit` 12 pass；`ux-pure-unit` 33 pass；`gate-count-sync` / `docs-sentinel` ALL PASS；`npm test` smoke 实测 `[smoke] ALL PASS（57 项）`（日志 `outputs/_diag/smoke-after-makerssplit-20261218.log`）。真 GPU 全量未重跑。
### 2026-12-18 · 硬化批次二十五：`08l-figure-watchers`（看烟花一家 watcher 簇 186 行搬家，`08b-figures` 1483 → 1297 行，仍属软限台账）

- **`src/08b-figures.js` 1483 → 1297 行（−186，只降）**：把原 L1298–L1483 的看烟花一家整段（186 行）逐行原文搬去新模块 `src/08l-figure-watchers.js`（197 行 = 头注释 4 + import 6 + 空行 1 + 原文 186）。原文两个 `export function`（`buildWatchers` 48 行 / `updateWatchers` 78 行）原样保留，一行未改；08b 仍 >800 属软限台账、未销账。
- **搬走的是什么**：`FW_AIM`（烟花空域中心 `(0, 39, −49)`，只抄 `12-env` 的 `FW_VOL` 中点常量、不反向 import）、`watchYaw(x, z)`、`WATCHERS`（私有数组）、`wrapWatcher(root)`（root→pivot 空组，逐帧动画只写 pivot，不碰 11-loop 每帧写的 root `position.y`/`rotation.x`/`rotation.z`/`visible`）、`buildWatchers()`（`WATCH_SPOTS` 5 人 = 2 大人 3 孩童，建场期按原顺序吃 8 次 `WR()` 定相位/跳跃/转身/仰头；`noMerge`、时段 slot 18~23、`fig.userData.watcher` 句柄全随行）、`updateWatchers(dt, t)`（入口先 `driveWalkers(dt)` 巡游观鱼者、再 `setGoPiecesVisible` 暴雨/大雪收棋（与 `fowlGrounded` 同口径），随后冬 + `starAmount ≥ 0.5` + 无 storm/thunder/snow + `rainAmount < 0.05` 门控；孩童雀跃 `air = sin(π·uu)` + 纵向压扁缓冲 + 换脚小跳 + 慢摆转身，大人只有极慢微摆；逐帧零随机）。
- **为什么这样切、依赖方向**：切片自由标识符只有 `THREE`（vendor）、`world`（02-scene）、`TAU`（00-config）、`ENV`（12-env）、`setGoPiecesVisible`（14-props）与 08b 的 `WR` / `makeScholar` / `makeChildScholar` / `driveWalkers`。新模块**单向 import 08b**（`WR` 仍是 `mulberry32(20261009)` 那枚同一对象，调用时机仍是 `08-assemble` 的 `buildWatchers();` 原位），08b 不 import 08l ⇒ 不成环；`FW_AIM` 继续只抄常量不 import 12-env。
- **`08b-figures.js` 回写**：新头注释 +2 行；删 `ENV` import 1 行（只被 `updateWatchers` 用，08b 代码行不再引用 ENV）；`14-props` import 行去掉 `setGoPiecesVisible`；为 08l 单向 import 补 3 个 `export ` 前缀：`makeScholar`（422 行）、`driveWalkers`（28 行）、`makeChildScholar`（120 行）—— 函数体逐字节未改；原 L2–L1296 其余行逐字节保留（脚本按行回填核对一致）。
- **调用方**：`src/08-assemble.js` L605 `import { buildWatchers, updateWatchers } from './08b-figures.js';` → `'./08l-figure-watchers.js'`（L603 注释同步一句）；L606 `export { updateWatchers };`、L607 `buildWatchers();` 原文不动，`11-loop.js`（经 08-assemble 转出 `updateWatchers`）与 `16d-actor-finish.js`（只取 `figures`）零改动。
- **台账只降**：`probe/module-size-guard.mjs` 的 `'08b-figures.js': 1483` → `1297`（只降；仍 >800 ⇒ 留在软限台账、未销账）；函数台账无增删改（切片内最大函数 `updateWatchers` 78 行 <120，`buildWatchers` 48 行），函数债仍 63 个；新模块 197 行 ≤800 不新增模块债。模块债仍 4 个（3 硬限 + 1 软限）。
- **数字同步**：模块 99 → 100（`src/08l-figure-watchers.js` 入 `sw.js` `MODULES`）；`CACHE` 桶 `suzhou-garden-v97` → `v98`；`srcLines` 51212 → 51223（实测 100 个 src 文件 `\n` 总数）；README / STATUS / STRUCTURE / VERIFICATION / CHANGELOG / DEBT 证据行（批二十五）与 00c-ux `DEMO_STATS.srcLines` 由脚本同步。
- **怎么验的**：`module-size-guard` ALL PASS（G1 硬限 3 个不增 / G2 4 个超软限模块全在台账内且未增长 / G3 63 个函数全部入账且未增长 / G4 台账 4 条）；`import-audit` PASS（src 100 模块）；`npm run -s check` PASS（100 模块，no-undef 102 单元 0 错，sw 应用壳 v98）；`npx eslint .` exit 0；`audit-fix-unit` 33/33 pass；`sw-module-unit` 5 pass；`gate-tags-unit` 12 pass；`ux-pure-unit` 33 pass；`gate-count-sync` / `docs-sentinel` ALL PASS；`unit:core` / `unit:light` / `unit:actor` pass；`npm test` smoke 实测 `[smoke] ALL PASS（57 项）`（日志 `outputs/_diag/smoke-after-watchsplit-20261218.log`）。真 GPU 全量未重跑。
### 2026-12-18 · 硬化批次二十四：`08k-figure-dress`（人物材质/贴图/躯干小工簇 307 行搬家，`08b-figures` 1788 → 1483 行，首次降到 ≤1500 退出硬限、仍属软限台账）

- **`src/08b-figures.js` 1788 → 1483 行（−305）**：把原 L102–L408 的材质/贴图/躯干小工簇整段（307 行）逐行原样搬去新模块 `src/08k-figure-dress.js`（314 行 = 头注释 4 + `import { THREE } from '../vendor.js';` + `import { WIND } from './01-materials.js';` + 空行 1 + 原文 307）。307 行原文逐字节未动，仅 9 行声明前加 `export ` 前缀：`figMat`（L102）、`figSilk`（L116）、`addHemFlutter`（L131）、`figSkinMat`（L176）、`figFaceMatA`（L335）、`figFaceMatC`（L336）、`figClothTexture`（L341）、`FIG_EW`（L399，该行 `const FIG_EW = 1.15, FIG_ED = 0.82;` 一行两名，两名都导出）、`profR`（L402）；原文自带 export 3 处（`silkSheenColor` / `ROBE_HEM` / `hemWeight`）不动。新模块导出 13 名。
- **搬走的是什么**：衣料 PBR 工厂 `figMat`；丝绸 sheen 门控 `SILK_ON`（`?silk=0` 逃生口，模块私有）与 `silkSheenColor` / `figSilk`；袍摆随风 `ROBE_WIND_ON`（`?robewind=0`，私有）/ `ROBE_HEM` / `hemWeight` / `addHemFlutter`（吃 `WIND` 的 `uTime`/`uWindGlobal`/`uWindVec`/`uRain`，不消耗 `jr()`）；`FIG_SKIN`（私有）/ `figSkinMat` / `figTexCache`（私有）/ `figFaceTexture`（137 行脸贴图，零随机，入函数债）/ `figFaceMatA` / `figFaceMatC`；`figClothTexture`（白底乘色织物贴图）；`FIG_EW` / `FIG_ED`；`profR`（袍身轮廓半径线性内插）。
- **为什么这样切、依赖方向**：该簇只吃 `THREE`（vendor）与 `WIND`（`01-materials.js`，仅 `addHemFlutter` 两行用），不 import `08b`、无依赖环；切片私有名 `SILK_ON` / `ROBE_WIND_ON` / `FIG_SKIN` / `figTexCache` / `figFaceTexture` / `document` 对余部零引用（已用 acorn 区间自由标识符探针 `outputs/_diag/probe-dress-slice-20261218.mjs` 核对）；余部仍需的 10 名 `figMat` / `figSilk` / `addHemFlutter` / `figSkinMat` / `figFaceMatA` / `figFaceMatC` / `figClothTexture` / `FIG_EW` / `FIG_ED` / `profR` 由 `08b` 一行 import 接回同一绑定。
- **`08b-figures.js` 余部（1483 行）**：新头注释 7 行（原 L1 + 批二十四说明两行 + 原 L2–L5）+ 原 import 3 行（`THREE` / `world` / `mesh`；`WIND` import 行删去 —— 08b 代码行不再用 WIND，只余注释提及）+ 原 L10–L17 共 8 行 + 上述新 import 1 行 + 空行 1 + 原 L19–L101（83 行：`jr` / `WR` 两条布局流、`FIG_HAIR`、`FIG_PALETTE`）+ 原 L409–L1788（1380 行逐字节未改：`makeScholar` 422 / `makeChildScholar` / `makeSeatedScholar` 270 / `buildFigures` / 马倌喂料 / 提桶 / `buildWatchers` / `updateWatchers` / `tickFigureAtmosphere` 等）。
- **台账只降 / 改归属**：`probe/module-size-guard.mjs` 的 `'08b-figures.js': 1788` → `1483`（只降；1483 ≤1500 ⇒ 退出硬限台账，仍 >800 ⇒ 留在软限台账、未销账）；`'08b-figures.js :: figFaceTexture': 137` → `'08k-figure-dress.js :: figFaceTexture': 137`（随搬家改归属，函数体未改、冻结值不变）；切片内其余函数均 <120 行不新入函数债；新模块 314 行不超软限。模块债仍 4 个（3 硬限 + 1 软限），函数债仍 63 个。
- **调用方与探针**：`08b-figures.js` 内调用点（`figSilk(P.robe, 0.92)`、`addHemFlutter(robe, 0.55/0.42)` 等）留在原处、经 import 同一绑定；`08j-figure-acts.js`、`08-assemble.js`、`11-loop.js`、`16d-actor-finish.js` 零改动。`probe/audit-fix-unit.mjs` 两处读源对象分清：调用点（`addHemFlutter(robe, …)`、`figSilk(P.robe, …)`）读 `08b-figures.js`；定义段（`hemWeight` 的 `?silk=0` 门控、`MeshPhysicalMaterial`、`addHemFlutter` 函数体不得吃 `jr()`）读 `08k-figure-dress.js`。首跑该单测两例红（`polish7`、`polish8`）即因读源对象混用，修正后 33/33 pass；无断言放宽。
- **数字同步**：模块 98 → 99（`src/08k-figure-dress.js` 入 `sw.js` `MODULES`）；`CACHE` 桶 `suzhou-garden-v96` → `v97`；`srcLines` 51203 → 51212（实测 99 个 src 文件 `\n` 总数）；README / STATUS / STRUCTURE / VERIFICATION / CHANGELOG / DEBT 证据行（批二十四）与 00c-ux `DEMO_STATS.srcLines` 一并由脚本同步。STATUS 基线表的 `module-size-guard` 行顺手校正为真值（硬限超限 3 个 · 模块债 4 · 函数债 63，原行自建账起未更新）。
- **怎么验的**：`module-size-guard` ALL PASS（G1 硬限 3 个不增 / G2 4 个超软限模块全在台账内且未增长 / G3 63 个函数全部入账且未增长 / G4 台账 4 条）；`import-audit` PASS（src 99 模块）；`npm run -s check` PASS（99 模块，no-undef 0 错）；`npx eslint .` exit 0；`audit-fix-unit` 33/33 pass；`sw-module-unit` 5 pass；`gate-tags-unit` 12 pass；`ux-pure-unit` 33 pass；`unit:core` / `unit:light` / `unit:actor` 全 pass；`gate-count-sync` / `docs-sentinel` ALL PASS；`npm test` smoke 实测 `[smoke] ALL PASS（57 项）`（日志 `outputs/_diag/smoke-after-dresssplit-20261218.log`）。真 GPU 全量未重跑。
### 2026-12-18 · 硬化批次二十三：`08j-figure-acts`（人物动作状态机整段 219 行搬家，`08b-figures` 2005 → 1788 行，硬限模块冻结值只降未销账）

- **`src/08b-figures.js` 2005 → 1788 行（−217）**：把原 L15 的 `_SIDES`（`const _SIDES = [-1, 1];`，模块常量免得每帧新建数组）与末尾原 L1788–2005 的人物动作状态机整段（218 行）共 219 行，逐字节未改搬去新模块 `src/08j-figure-acts.js`（225 行 = 头注释 3 + import 1 + 空行 1 + 原 L15 + 空行 1 + 原文 218）。
- **搬走的是什么**：块注释「人物动作状态机（2026-10-21 · 人物 P0『不换模型加动作』）」及其三条纪律 —— 每个角色一个 `userData.act = { kind, c, w, ph, period, spine, head, arms, hop }`；`kind` 按身份/姿势在第一次驱动时定死、运行期不再改；`c` 动作时钟只吃 `dt` 且只在 `visible` 时累加；只写新加的 pivot 层不做 FK 重定向；相位由站位散列派生、不吃 `jr`/`WR`；起落一律用 `figSmooth`（两端导数为 0）的包络、不用高频 sin。函数：`figSmooth`（6 行）、`figHash`（6 行）、`figWin`（3 行）、`figActInit(f)`（25 行，`ph: h * TAU`）、`export function tickFigureAction(f, dt)`（153 行整函数：先生作揖 salute / 品茗举盏 sip / 对弈思考 board / 抚琴 qin / 书童小跳 hop / 仕女汲水 draw 六种动作，左右臂 `for (const s of _SIDES)` 取 `arms.R` / `arms.L`）。
- **为什么这样切**：eslint-scope 交叉引用显示该段对余部零引用（`inside used outside: none`），只吃全局 `Math`、`TAU`×8（来自 `00-config`）与 `_SIDES`×1；`_SIDES` 在余部再无第二处使用（全文件只有声明行 L15 与切片内 L1876 的 `for (const s of _SIDES)`）⇒ 随切片走；其余函数都在原模块匿名编号末尾之后（余部匿名编号止于 `(anon#19)`）⇒ 余部 `(anon#N)` 序号不变，冻结项 `figFaceTexture` 137、`makeScholar` 422、`makeSeatedScholar` 270、`updateWatchers` 78 等全不动。
- **新模块只依赖 `00-config` 的 `TAU`、不 import `08b`**：`import { TAU } from './00-config.js';` 一行；只导出原文里已 `export` 的 `tickFigureAction`（切片内无其他 export）；无 `THREE` 等其他 import；不新增任何依赖环。
- **`08b-figures.js` 先 import 再 export 列表转出、调用方零改动**：余部 = 新头注释 5 行（原 L1 + 批二十三说明两行 + 原 L2–L3）+ 原 import 10 行（L4–L13，余部仍用 `THREE` / `TAU` 等）+ `import { tickFigureAction } from './08j-figure-acts.js';` + `export { tickFigureAction };`（同一绑定；原先的 `export function tickFigureAction` 变为先 import 再 export）+ 空行 + 原 L17–L1786（1770 行逐字节未改：`jr`/`WR` 两条布局流、`FIG_HAIR`/`FIG_PALETTE`、材质与贴图小工、`makeScholar` / `makeChildScholar` / `makeSeatedScholar`、`buildFigures`、马倌喂料、提桶、看烟花一家 `buildWatchers` / `updateWatchers`）。`11-loop.js:55`（`import { tickFigureAction } from './08b-figures.js';`）、`08-assemble.js`、`16d-actor-finish.js` 三处 import 一行未改，运行时取到同一函数绑定。
- **台账只降 / 改归属**：`probe/module-size-guard.mjs` 的 `'08b-figures.js': 2005` → `1788`（只降；1788 仍 >1500 ⇒ 仍属硬限台账，未销账，硬限到期日 2027-03-31 不变）；`'08b-figures.js :: tickFigureAction': 153` → `'08j-figure-acts.js :: tickFigureAction': 153`（随搬家改归属，函数体未改、冻结值不变）。新模块 225 行不超软限、不新增模块债；切片内其余函数均 <120 行 ⇒ 不新入函数债。模块债仍 4 个（4 硬限 / 0 软限），函数债仍 63 个。
- **探针零改动**：`probe/audit-fix-unit.mjs` 读 `08b-figures.js` 源文本的断言对象是 `hemWeight` / `addHemFlutter` 袍摆与 `silk` 段（原 L100–L153 一带），都在余部；`probe/_actor-sim/hooks.mjs` 只是模块名映射表，不读源码；其余探针只 `module-size-guard.mjs` 提及 `08b`（已改归属）。
- **数字同步**：模块 97 → 98（`src/08j-figure-acts.js` 入 `sw.js` `MODULES`）；`CACHE` 桶 `suzhou-garden-v95` → `v96`；`srcLines` 51195 → 51203（实测 98 个 src 文件 `\n` 总数）；README / STATUS / STRUCTURE / VERIFICATION / CHANGELOG / DEBT 证据行（批二十三）与 00c-ux `DEMO_STATS.srcLines` 一并由脚本同步。
- **怎么验的**：`module-size-guard` ALL PASS（G1 4 个硬限不增 / G2 0 个模块超软限 / G3 63 个函数全部在台账内且未增长 / G4 台账 4 条）；`import-audit` PASS（src 98 模块）；`npm run -s check` PASS（98 模块，no-undef 0 错）；`npx eslint .` exit 0；`audit-fix-unit` 33/33 pass；`sw-module-unit` 5 pass；`gate-tags-unit` 12 pass；`ux-pure-unit` 33 pass；`gate-count-sync` / `docs-sentinel` ALL PASS；`npm test` smoke 实测 `[smoke] ALL PASS（57 项）`（日志 `outputs/_diag/smoke-after-actsplit-20261218.log`）。真 GPU 全量未重跑。
### 2026-12-18 · 硬化批次二十二：`15k-horse-behavior`（马的生命行为层 369 行整块搬家，`15c-horse-life` 1112 → 744 行，第十八笔还清的模块债）

- **`src/15c-horse-life.js` 1112 → 744 行**：把原 L23–391 共 369 行（逐字节未改）整块搬去新模块 `src/15k-horse-behavior.js`（378 行 = 头注释 3 + import 5 + 空行 1 + 原文 369）：`HORSE_LIFE` 数组与 `export const _sr = mulberry32(20261011)` 私有流、白雾 billboard 临时对象 `_lifePP` / `_lifeDrift`、`horseLifeDebug` / `horseLifeState` / `tinkerPoseDebug` 三个诊断函数、`horseBreathMesh = makeBreathMesh('horseBreath', 48, 0.45)`、`HORSE_GAIT` 步态表、`_horseBlobMat` 与 `attachHorseBlob(slot)` 贴地软影、`GAIT_OFFSET` / `GAIT_KEYS` / `gaitPose(mode, phase, out)` 步态相位、`holdHorse(h, on)`、`updateHorseGait(h, dt)`、`_leg4` / `anyBreathAlive`、`tickStableLife(dt)`（153 行整函数：吃草 / 受喂 / 步态 / 甩尾 / 抬蹄 / 马驹跟随 + 冬季白气 `BREATH.vis > BREATH.minVis` 与 `breathFade(u)` + `flushPuffs`）。
- **为什么不把 `_tinkerWarned` 一起搬**：它仍在余部 `loadStableHorses` 的 Tinker 分支被读写（`if (missing.length && !_tinkerWarned){ _tinkerWarned = true; console.warn('[马·Tinker] 缺骨骼：' + missing.join(',')); }` 与 `else if (!_tinkerWarned){ … }`）—— 搬走会变成给 import 绑定赋值（只读，运行时 TypeError）；切片对余部零引用（eslint-scope 算切片 outer 引用 0）⇒ 原 L19–22 四行（空行 + 注释两行 + `let _tinkerWarned = false;`）留在 `15c`。
- **新模块只依赖五个模块、不 import `15c`**：`./00-config.js`（`mulberry32, HOOKS`）、`./15b-horse-rig.js`（`_stT, advanceStableTime, applyTinkerPose, applyRodinPose, _tv`）、`../vendor.js`（`THREE`）、`./15a-shared.js`（`makeSoftAlphaTex`）、`./06n-breath.js`（`BREATH, makeBreathMesh, breathDrift, breathFade, writePuff, flushPuffs`）；原文里已 `export` 的 14 个名字原样导出。`15c` 原本就静态 import `06n-breath`（经 `12-env` 既有传递可达 `15-stable`→`15c` 的旧环），本次不新增任何依赖边、不加环。
- **`15c-horse-life.js` 先 import 再 export 列表转出、调用方零改动**：余部 = 新头注释 6 行 + import/转出 13 行 + 原 L19–22（4 行）+ 原 L392–1112（721 行逐字节未改）。`import { HORSE_LIFE, _sr, horseLifeDebug, horseLifeState, tinkerPoseDebug, horseBreathMesh, HORSE_GAIT, _horseBlobMat, attachHorseBlob, GAIT_OFFSET, gaitPose, holdHorse, updateHorseGait, tickStableLife } from './15k-horse-behavior.js';` 后 `export { HORSE_LIFE, _sr, horseLifeDebug, horseLifeState, tinkerPoseDebug, horseBreathMesh, HORSE_GAIT, _horseBlobMat, attachHorseBlob, GAIT_OFFSET, gaitPose, holdHorse, updateHorseGait, tickStableLife };`（同一绑定）；`mulberry32, HOOKS` 余部仍用（`horseSrcOnce` 的 `mulberry32(7)` 等与 `HOOKS`）；只被切片用的 `_stT` / `advanceStableTime` / `applyTinkerPose` / `applyRodinPose` / `_tv`、`makeSoftAlphaTex`、`BREATH` / `makeBreathMesh` / `breathDrift` / `breathFade` / `writePuff` / `flushPuffs` 从 `15c` 的 import 收敛掉。
- **余部一行未改**：下载必须在模块求值期发起的注释、`_horseSrc` / `horseSrcOnce`、`HORSE_MODEL = 'rodin'`、`settleRodin` / `bakeRodinGeometry` / `rodinSrcOnce` / `_RODIN_BOOT` / `rodinRigData` / `_rodinRigCache` / `rodinRigOf`、`_horseLoadStarted` / `rodinSlotModel` / `loadRodinHorses`（含 `markArtLicense(root, 'labelHorse')`、伪蒙皮 rig）、`loadStableHorses`（Tinker 缺骨警告仍写本文件 `_tinkerWarned`）、`_horseCoat` / `horseCoatMaps`、`makeHorse`、尾注「可行驶的马车」。`15-stable.js`（`horseLifeDebug, horseLifeState, holdHorse, tinkerPoseDebug, horseBreathMesh, tickStableLife, loadStableHorses, makeHorse`）、`15d-carriage.js`（`gaitPose`）、`15e-stable.js`（`makeHorse`）三处 import 一行未改；探针运行时 dynamic import `/src/15c-horse-life.js` 的 `tickStableLife` / `horseLifeDebug` 仍经转出取到同一函数。
- **台账只降 / 改归属**：`probe/module-size-guard.mjs` 删 `'15c-horse-life.js': 1112`（744 ≤ 800，销账）；`'15c-horse-life.js :: tickStableLife': 153` → `'15k-horse-behavior.js :: tickStableLife': 153`（随搬家改归属，函数体未改、冻结值不变）；`15c` 余部因前面少了 3 个短匿名函数，原 `'15c-horse-life.js :: (anon#21)': 236` / `(anon#22)': 233`（`loadStableHorses` 内 `tinkerBuffer().then` 与嵌套 parse 回调）在 guard 的「同文件按出现顺序编号」下前移为 `(anon#18)` / `(anon#19)`（行 328/330，函数体与冻结值 236/233 不变，只在台账改键）；新模块 378 行不超软限、不新增模块债，切片内除 `tickStableLife` 外无 >120 行函数 ⇒ 函数债仍 63 个。模块债 5 → 4。
- **探针只改读源**：`probe/audit-fix-unit.mjs` 的 `const src15c = readFileSync(new URL('../src/15c-horse-life.js', import.meta.url), 'utf8')` 改读 `'../src/15k-horse-behavior.js'`（`tickStableLife` 里的 `BREATH\.vis > BREATH\.minVis` 与 `breathFade\(u\)` 两句随之搬去；断言与正则一字未改，变量名仍叫 `src15c` 以免牵动其他断言）。`art-license-unit` 读 `15c` 断言的 `markArtLicense(root, 'labelHorse')` 仍在 `loadRodinHorses`（余部）⇒ 不动。
- **数字同步**：模块 96 → 97（`src/15k-horse-behavior.js` 入 `sw.js` `MODULES`）；`CACHE` 桶 `suzhou-garden-v94` → `v95`；`srcLines` 51185 → 51195（实测 97 个 src 文件 `\n` 总数）；README / STATUS / STRUCTURE / VERIFICATION / CHANGELOG / DEBT 证据行（批二十二）与 00c-ux `DEMO_STATS.srcLines` 一并由脚本同步。
- **怎么验的**：`module-size-guard` ALL PASS（G1 4 个硬限不增 / G2 超软限 4 个模块全部在台账内且未增长 / G3 63 个函数全部在台账内且未增长 / G4 台账 4 条）；`import-audit` PASS（src 97 模块）；`npm run -s check` PASS（97 模块，no-undef 0 错）；`npx eslint .` exit 0；`audit-fix-unit` 33/33 pass；`sw-module-unit` 5 pass；`gate-tags-unit` 12 pass；`ux-pure-unit` 33 pass；`gate-count-sync` / `docs-sentinel` ALL PASS；`npm test` smoke 实测 `[smoke] ALL PASS（57 项）`（日志 `outputs/_diag/smoke-after-behaviorsplit-20261218.log`）。真 GPU 全量未重跑。
### 2026-12-18 · 硬化批次二十一：`06o-peach-tree`（桃树骨架 `makePeachTree` 整函数 + 三份实例清单/桃果材质/阶段开关搬家，`06l-orchard` 1026 → 237 行，第十七笔还清的模块债）

- **`src/06l-orchard.js` 1026 → 237 行**：把四段原文（共 791 行，逐字节未改）整块搬去新模块 `src/06o-peach-tree.js`（800 行整 = 头注释 2 + import 6 + 原文状态 11 + 原文 `FRUIT_STAGE_ON` 1 行 + 空行 + 原文 `baseY` 注释 6 + 原文函数 773）：`makePeachTree(x, z, scale = 1, baseY = 0, opts = {})` 整函数（原 L30–802：私有随机流 `mulberry32((Math.round(x * 1000) * 73856093) ^ (Math.round(z * 1000) * 19349663))`、根颈 + 不规则斜根、主枝、三级枝 `opts.subTwig`、枯枝挂灯 `InstancedMesh`（`name: treeLanterns`）、挂点取样 / 冠层叶幕壳 / 桃叶 / 桃花三态（花·苞·凋）/ 桃果与落瓣 / 红梅青梅 `opts.greenFruit && FRUIT_STAGE_ON` 分支）；`treeLanternInsts` / `budMeshes` / `witheredMeshes` 三份可变数组、`TREE_LANTERN_MAT`（MeshBasic + toneMapped:false + transparent + depthWrite:false）与 `MATB = { treeLantern: TREE_LANTERN_MAT }`（原 L12–22）；`baseY` 说明注释（原 L24–29）；`export const FRUIT_STAGE_ON = (() => { try { return !/[?&]fruitstage=0\b/.test(location.search); } catch { return true; } })();`（原 L814）。
- **状态跟着桃树走、仍是同一份引用**：三个数组是探针/门禁按名取用的可变实例清单（花苞 `budMeshes`、凋花 `witheredMeshes` 由 `makePeachTree` 内 push；`treeLanternInsts` 同理），`MATB.treeLantern` 是挂灯材质、`FRUIT_STAGE_ON` 在 `opts.greenFruit` 分支里读 —— 这五个绑定随函数一起归新模块顶层持有（`export const` 原文不变）。新模块只依赖六个叶子模块：`../vendor.js`（THREE, mergeGeometries）、`./00-config.js`（mulberry32, TAU）、`./06k-willow.js`（tubeRadiusRamp）、`./01-materials.js`（MAT）、`./03-factory.js`（mesh）、`./06c-organs.js`（makeTreeLanternGeo, treeLanternColor, makePeachLeafGeo, makePeachFlowerGeo, makePlumWitheredGeo, makePlumBudGeo, makePeachFruitGeo）；不 import `06l`，不依赖 `06-vegetation` 门面 ⇒ 无环（`06l` 的依赖里也没有任一可达 `06l` 的回路）。
- **`06l-orchard.js` 原位留门面转出、调用方零改动**：余部 = 新头注释 4 行 + import 10 行 + 原 L803–1026 去掉已搬走的 L814（223 行，逐字节未改）：`import { THREE } from '../vendor.js';`、`import { mulberry32, TAU } from './00-config.js';`、`import { MAT } from './01-materials.js';`、`import { mesh } from './03-factory.js';`、原两行「⚠️ 依赖方向必须走叶子模块」注释、`import { makePlumFlowerGeo, makeReedBladeGeo } from './06c-organs.js';`、`import { makePeachTree, treeLanternInsts, budMeshes, witheredMeshes, TREE_LANTERN_MAT, MATB, FRUIT_STAGE_ON } from './06o-peach-tree.js';`、`export { makePeachTree, treeLanternInsts, budMeshes, witheredMeshes, TREE_LANTERN_MAT, MATB, FRUIT_STAGE_ON };`（先 import 再 export 列表，同一绑定）。`06l` 头 import 收敛掉只被桃树用的 `mergeGeometries` / `tubeRadiusRamp` 与 06c-organs 的七个几何工厂（`makeTreeLanternGeo` / `treeLanternColor` / `makePeachLeafGeo` / `makePeachFlowerGeo` / `makePlumWitheredGeo` / `makePlumBudGeo` / `makePeachFruitGeo`）；`MAT` 与 `mesh` 在余部仍用（梅/桂/兰），`THREE` / `mulberry32` / `TAU` 余部仍用。
- **余部一行未改**：`FRUIT_STAGE`（五个 uniform 值对象）、`stageInject`（链式包装 `onBeforeCompile`）、`installFruitStages` 与顶层调用 `installFruitStages();`、`_fsv`、`applyFruitStages`（`12f-season.js` 每帧写 uniform 的入口）以及 `makePlumTree` / `makeOsmanthusTree` / `makeOrchidPot` 与孤立尾注释全在原位；`06o` 在 `06l` 之前求值（`06l` 静态 import `06o`），`06o` 顶层只做 `new THREE.MeshBasicMaterial` 与 `location.search` 正则判定，不吃全局随机流。`06i-trees.js` 门面（`import { treeLanternInsts, TREE_LANTERN_MAT, makePeachTree, makePlumTree, makeOsmanthusTree, makeOrchidPot } from './06l-orchard.js'`）与 `12f-season.js`（`applyFruitStages`）一行未动。
- **台账只降 / 改归属**：`probe/module-size-guard.mjs` 删 `'06l-orchard.js': 1026`（237 ≤ 800，销账）；函数键 `'06l-orchard.js :: makePeachTree': 773` → `'06o-peach-tree.js :: makePeachTree': 773`（随搬家改归属，函数体未改、冻结值不变）；新模块 800 行不超软限（判据 `> 800`）不新增模块债；搬出的其余函数/内嵌箭头函数均 < 120 行不入账 ⇒ 函数债仍 63 个。模块债 6 → 5。
- **探针零改动**：`peach-form-guard` 等运行时按名找 `peachTrunk` / `plumBuds` 等网格，不读源文本；`module-size-guard.audit()` 导出的审计与自检未动。
- **数字同步**：模块 95 → 96（`src/06o-peach-tree.js` 入 `sw.js` `MODULES`）；`CACHE` 桶 `suzhou-garden-v93` → `v94`；`srcLines` 51174 → 51185（实测 96 个 src 文件 `\n` 总数）；README / STATUS / STRUCTURE / VERIFICATION / CHANGELOG / DEBT 证据行（批二十一）与 00c-ux `DEMO_STATS.srcLines` 一并由脚本同步。
- **怎么验的**：`module-size-guard` ALL PASS（G2 超软限 5 个模块 / G3 63 个函数 / G4 台账 5 条）；`import-audit` PASS（src 96 模块）；`npm run -s check` PASS（96 模块，no-undef 0 错）；`npx eslint .` exit 0；`sw-module-unit` 5 pass；`gate-count-sync` / `docs-sentinel` ALL PASS；`npm test` smoke 实测 `[smoke] ALL PASS（57 项）`（日志 `outputs/_diag/smoke-after-peachsplit-20261218.log`）。真 GPU 全量未重跑。
### 2026-12-18 · 硬化批次二十：`12m-meteors`（流星雨整段 + 共用 `skyAt` 搬家，`12b-sky` 1125 → 793 行，第十六笔还清的模块债）

- **`src/12b-sky.js` 1125 → 793 行**：把流星雨整段（原 L811–1125，315 行，直到文件末行）原样搬去新模块 `src/12m-meteors.js`（349 行 = 头注释 9 + import 3 + `let ENV` / `bindMeteorEnv` 2 行 + 原 L67–84 的 18 行 + 原 L811–1125 的 315 行，加必要空行）：`METEORS` 状态、私有随机流 `mulberry32(20261010)` 的 `_mtr` / `mtR`、`MT_N` / `MT_R` / `MT_K` / `MT_BR_*` / `MT_CEIL` / `MT_FB_MUL`、`_mtStart`~`_mtTmp2` 粒子状态数组、`MT_RADIANT` / `MT_PAL` / `MT_WSUM`、`mtPickColor` / `mtRadiantDir` / `mtSpawn`、模块期建网格的裸块（GTAO 法线 pass 认装配收尾时在场景里的网格）、`_mtOn` 门控、`setMeteorsForce` / `meteorState` / `tickMeteors`。
- **`skyAt` 随流星走、闪电回用**：闪电与流星共用的画面坐标反投影工具 `skyAt`（原 L67–84：暂存向量 `_lnNd`、2026-09-30 俯视机位教训的注释、函数本体）搬入新模块并由其导出 —— 这 18 行里只有 `skyAt` 声明行前加了 `export ` 一个关键字（要能被回引），函数体与注释一字未动，拆分脚本自检只此 1 行改形；`12b-sky` 余部 `import { skyAt, bindMeteorEnv, METEORS, setMeteorsForce, meteorState, tickMeteors } from './12m-meteors.js'` 后，闪电侧 `lnStrike` 等对 `skyAt` 的调用一字未改。
- **破环插槽原样保留、`12-env` 零改动**：新模块只依赖 `../vendor.js`（THREE）、`./02-scene.js`（camera, scene）、`./00-config.js`（mulberry32），绝不 import `12-env`；`12-env.js` 照旧调 `bindSkyEnv(ENV, () => applyEnv(ENV.cur))`，`12b-sky` 的 `bindSkyEnv` 在同一行末尾转发 `bindMeteorEnv(state)` ⇒ 注入时刻与原先一致。`12b-sky` 头部 import 原样保留（余部仍全部用到），另加 `export { METEORS, setMeteorsForce, meteorState, tickMeteors };` 两行形式的转出（先 import 再 export 列表，不写 `export … from`）；`METEORS` 等四名对外仍是同一绑定，`11-loop` 与 `12-env` 的 import 零改动。
- **余部逐字节未改**：`12b-sky` 余下内容 = 原 L1–18 + 新 2 行 + 原 L19–66 + 原 L85–809，闪电（`LIGHTNING` / `buildLightning` / `lnFlashAt` / `lnStrike` / `tickLightning` / `lnApply`）、天象灯光仲裁器（`_skyLnF` / `_skyFwF` / `_applySkyLightBoost`）、烟花整段与 `tickFireworks`（122 行，函数键仍在 `12b-sky.js`，冻结值不变）全在。拆分脚本逐字节自检：316 行（流星 315 行原文 + `skyAt` 声明行加 `export ` 后的那一行）与 `_lnNd`/注释 17 行原文同新文件还原一致、12b 三段还原一致，espree 解析两文件通过；首跑 smoke 报 `does not provide an export named 'skyAt'`（`skyAt` 原是非导出函数）⇒ 还原 12b、补上声明行 `export ` 后重跑，smoke 全绿。
- **台账只降 / 销账**：`probe/module-size-guard.mjs` 删 `'12b-sky.js': 1125`（793 ≤ 800，销账）；函数键 `'12b-sky.js :: tickFireworks': 122` 不动；搬出的 `mtSpawn`（71）、`lnStrike`（142）、`lnFlashAt` 等均 < 120 行不入账（`lnStrike` 与 `mtSpawn` 原就未超软限）⇒ 函数债仍 63 个。模块债 7 → 6。
- **探针零改动**：`physics-consistency` 读的 `FW_GRAV` 与 `runtime-edge-unit` 读的 `fwSparkBudget` / `FW_SPARKS` 都留在 `12b-sky` 未动；`meteor-guard` / `thunder-guard` 等只走运行时 `window.__garden.meteorState` / `setMeteorsForce`，不读源文本。
- **数字同步**：模块 94 → 95（`src/12m-meteors.js` 入 `sw.js` `MODULES`）；`CACHE` 桶 `suzhou-garden-v92` → `v93`；`srcLines` 51157 → 51174（实测 95 个 src 文件 `\n` 总数）；README / STATUS / STRUCTURE / VERIFICATION / CHANGELOG / DEBT 证据行（批二十）与 00c-ux `DEMO_STATS.srcLines` 一并由脚本同步。
- **怎么验的**：`module-size-guard` ALL PASS（G2 超软限 6 个模块 / G3 63 个函数 / G4 台账 6 条）；`import-audit` PASS（src 95 模块）；`npm run -s check` PASS（95 模块，no-undef 0 错）；`npx eslint .` exit 0；`sw-module-unit` 5 pass；`gate-count-sync` / `docs-sentinel` ALL PASS；`npm test` smoke 实测 `[smoke] ALL PASS（57 项）`（日志 `outputs/_diag/smoke-after-meteors-20261218.log`）。真 GPU 全量未重跑。
### 2026-12-18 · 硬化批次十九：`15j-garden-flora`（花圃底稿簇搬家，`15f-flower-garden` 1148 → 511 行，第十五笔还清的模块债）

- **`src/15f-flower-garden.js` 1148 → 511 行**：把原 L36–679（644 行）整簇原样搬去新模块 `src/15j-garden-flora.js`（673 行 = 头注释 18 + 只含切片所需 import 6 + 空行 + 原文 644 + 尾段别名导出 4）：`FG` / `DRIFTS` 地表常量表、`SPECIES` 物种表（含 `jasmine` / `paeonia` / `hosta` / `begonia` 四条顶层赋值）与 `MUM_BY_DRIFT`、`GARDEN2_ON` 开关、`TER` 台地测算与 `gy`；几何小工 `blobR` / `blobEdge` / `ss` / `scatterDrift` / `headGeo` / `bladeClump` / `shrubMound` / `wintersweetSkeleton` / `branchPoint` / `twigGeo` / `stoneGeo` / `growMat` / `growDepthMat` / `stalkGeo` / `bladeClumpTop`、`plantSpecies`（含 `leaves.customDepthMaterial = growDepthMat(leafMat.userData.uGrow)` 生长深度材质）；贴图 `canvasTex` / `iceCrackTex` / `huajieTex`（花街铺地程序贴图）与 `PLAZA_A` / `PLAZA_RC` / `PLAZA_P` / `plazaOutline`；`pathRibbon` / `plazaPatch` / `terraceTop`。私有抖动流 `mulberry32(41)`、`WINTERSWEET_BRANCHES = wintersweetSkeleton()` 与 `_m4` / `_q` / `_p` / `_s` / `_c` / `_Y` 临时量随簇走，仍是同一份。
- **原文逐字节未改、顶层求值次序不变**：切片 644 行无一字改形（拆分脚本逐字节自检 + espree 解析通过）。切片依赖 `../vendor.js`（THREE, mergeGeometries）、`00-config`（mulberry32）、`01-materials`（addWind）、`05-water`（groundHeight）、`06h-rock`（fbm3）、`15g-swing`（inSwingClear），只 import 切片实际引用到的名字；`15f` 以静态 import 拿回，ESM 先求值 `15j`（`new THREE.Matrix4` ×5、`Object.freeze`、`WINTERSWEET_BRANCHES`、`SPECIES.jasmine` 等）再求值 `15f` 余部 —— 与搬家前同在 `15f` 顶层求值的先后完全一致，且 `15j` 的依赖（00-config / 01-materials / 05-water / 06h-rock / 15g-swing / vendor）无一可达 `15f`，无环。
- **为什么用别名转出三个短名**：`gy`、`stoneGeo`、`_m4` 是通用短名，其它模块里有同名的局部变量（如 `14-props` 的 `stoneGeo`、`12c-festival` 的 `_m4`、十余个模块里的 `gy`）；`import-audit` 对「跨模块同名标识符」有误判风险（批十七 `LR` / `lrr` 先例）。所以 `15j` 内 `export { gy as gardenY, stoneGeo as gardenStoneGeo, _m4 as gardenM4 }`，`15f` 门面 `import { …, gardenY as gy, gardenStoneGeo as stoneGeo, gardenM4 as _m4 }` —— 仍是同一绑定（函数 / 对象引用不变），`15f` 余部与任何探针读到的名字都不变。其余导出名（`FG` / `DRIFTS` / `SPECIES` / `GARDEN2_ON` / `MUM_BY_DRIFT` / `TER` / `blobR` / `blobEdge` / `scatterDrift` / `plantSpecies` / `iceCrackTex` / `huajieTex` / `pathRibbon` / `plazaPatch` / `terraceTop`）全仓仅 `15f` 消费、原名导出；`FG` / `DRIFTS` / `GARDEN2_ON` 仍由 `15f` `export { … }` 转出。只内部用的 `ss` / `headGeo` / `bladeClump` / `shrubMound` / `wintersweetSkeleton` / `branchPoint` / `twigGeo` / `growMat` / `growDepthMat` / `stalkGeo` / `_q` / `_p` / `_s` / `_c` / `_Y` / `WINTERSWEET_BRANCHES` / `bladeClumpTop` / `canvasTex` / `PLAZA_*` / `plazaOutline` 不导出。
- **余部一行未改、外层调用方零改动**：`15f` 余下 469 行（原 L680–1148）逐字节未改 —— `makeFlowerGarden`（438 行，函数债仍在 `15f`）、`GARDEN_BANANA`、`FLOWER_GARDEN`、`ease` / `chan`、`tickFlowerGarden` 与 `SPECIES.ophio` 追加全在；`08-assemble.js` 的 `import { makeFlowerGarden, GARDEN_BANANA } from './15f-flower-garden.js'`、`11-loop.js` 的 `import { tickFlowerGarden, GARDEN_BANANA } from './15f-flower-garden.js'` 一行未动。`15f` 头 import 收敛掉只被切片引用的 `addWind` / `groundHeight` / `fbm3` / `inSwingClear` 四名。
- **台账只降 / 销账**：`probe/module-size-guard.mjs` 删 `'15f-flower-garden.js': 1148`（511 ≤ 800，销账）；函数键 `'15f-flower-garden.js :: huajieTex': 152` → `'15j-garden-flora.js :: huajieTex': 152`、`'15f-flower-garden.js :: (anon#7)': 150` → `'15j-garden-flora.js :: (anon#7)': 150`（随簇改归属，函数体未改、冻结值不变）；`makeFlowerGarden` 438 留 `15f`。搬出簇内其余函数均 < 120 行不入账 ⇒ 函数债仍 63 个。模块债 8 → 7。
- **探针只改读取路径、断言一字未动**：`probe/audit-fix-unit.mjs` 里读 `15f` 源文本找 `leaves.customDepthMaterial = growDepthMat(leafMat.userData.uGrow)` 的那一处，读取路径改为 `../src/15j-garden-flora.js`（该行随簇搬走；同批五 / 批八先例）。`sound-module-unit` 读的 `GARDEN_BANANA` 仍在 `15f` 未动。
- **数字同步**：模块 93 → 94（`src/15j-garden-flora.js` 入 `sw.js` `MODULES`）；`CACHE` 桶 `suzhou-garden-v91` → `v92`；`srcLines` 51121 → 51157（实测 94 个 src 文件 `\n` 总数）；README / STATUS / STRUCTURE / VERIFICATION / CHANGELOG / DEBT 证据行（批十九）与 00c-ux `DEMO_STATS.srcLines` 一并由脚本同步。
- **怎么验的**：`module-size-guard` ALL PASS（G1 硬限 4 / G2 超软限 7 个模块 / G3 63 个函数 / G4 台账 7 条）；`import-audit` PASS（src 94 模块）；`npm run -s check` PASS（94 模块，no-undef 0 错）；`npx eslint src/15f-flower-garden.js src/15j-garden-flora.js` exit 0；`sw-module-unit` 5 pass；`audit-fix-unit` 33 pass；`unit:core` 390 / `unit:light` 245 / `unit:actor` 17 全 pass；`gate-count-sync` / `docs-sentinel` ALL PASS；`npm test` smoke 实测 `[smoke] ALL PASS（57 项）`（日志 `outputs/_diag/smoke-after-flora-20261218.log`）。真 GPU 全量未重跑。
### 2026-12-18 · 硬化批次十八：`08i-hero-stale`（特置立峰·云根整簇搬家，`08-assemble` 1019 → 658 行，第十四笔还清的模块债）

- **`src/08-assemble.js` 1019 → 658 行**：把原 L493–862（370 行）整簇搬去新模块 `src/08i-hero-stale.js`（393 行 = 头注释 13 + import 11 + 空行 + 原文 370）：`HERO_POS` 预计算块（岸线半径表反推的落位）+ 石矶 + 主峰（`proc` 程序化 SDF / `?heroSrc=glb` 试水件）+ 两伴石 + 石根草叶 + 「云根」题名石刻 + 回填 `hero` / `stele` 近观机位。
- **两行改形、函数体逐字节未改**：簇内只有 `heroStones`（353 行）的首末两行改变 —— 原 L510 `deferBootFirst('立峰·云根', function heroStones(){` → `export function heroStones(){`，原 L862 `});` → `}`；其余 368 行原文逐字节比对一致（拆分脚本自检）。`heroStones` 原本不是导出名（只是 `deferBootFirst` 里的具名函数表达式），现在具名函数声明住新模块、`08-assemble` 用 `import { HERO_POS, heroStones } from './08i-hero-stale.js';` 拿回来。
- **为什么登记点必须留在 `08-assemble` 原位**：`deferBootFirst` 是 `unshift` 插队登记 —— 立峰是最后一个 `unshift` 的 ⇒ 排在最前（队序 立峰 → 花圃 → 马厩 → 柳/竹…）。若让新模块在顶层自行登记，ESM 会先求值依赖（早于 `08-assemble` 里的马厩 / 花圃 / 竹 登记），后执行的 `unshift` 反而把花圃 / 马厩排到立峰前面 ⇒ 队序反转。所以原位只留一行 `deferBootFirst('立峰·云根', heroStones);`（与 W1/W2/W3「整段原样搬走、原位调用」同法）。新模块顶层只多算出 `HERO_POS`（几个乘加，不吃随机流）；真正贵的 SDF 几何仍在那行登记里、首帧之后才跑。
- **依赖方向与调用方零改动**：`08i-hero-stale.js` 只 import `../vendor.js`（THREE）、`./00-config.js`（`TAU, CFG, mulberry32, rnd, bootMark`）、`./09-lights.js`（`validateGeometry`）、`./02-scene.js`（`world, camera`）、`./06e-assets.js`（`loadAssetOnce`）、`./06h-rock.js`（`makeTaihuHeroGeo, BOULDER_LEGACY`）、`./06c-organs.js`（`makeReedBladeGeo`）、`./05-water.js`（`POND_RADII, markUnderwater`）、`./03-factory.js`（`mesh`）、`./01-materials.js`（`MAT, rockNormalTex, registerWeatherRoles`）、`./08g-walk-cam.js`（`VIEWPOINTS`，原样从 08g 取，不反向 import 08-assemble ⇒ 无环）。`08-assemble.js` 原 L493 处留 11 行门面（8 行注释 + `import { HERO_POS, heroStones } from './08i-hero-stale.js';` + `export { HERO_POS };` + `deferBootFirst('立峰·云根', heroStones);`）：对外只转出 `HERO_POS`（原样 `export let`，`11-loop` / `11f-yuanqian` / `main` 及 `buildViewpoints(HERO_POS)` 零改动）。头 import 收敛掉余部零引用的 12 名：`validateGeometry`（09-lights）、`camera`（02-scene）、`mulberry32` / `rnd` / `CFG`（00-config）、删 `06e-assets` 整行、`makeTaihuHeroGeo`（06h-rock）、删 `06c-organs` 整行、`POND_RADII` / `markUnderwater`（05-water）、`rockNormalTex` / `registerWeatherRoles`（01-materials）。
- **台账只降 / 销账**：`probe/module-size-guard.mjs` 删 `'08-assemble.js': 1019`（658 ≤ 800，销账）；函数键 `'08-assemble.js :: heroStones': 353` → `'08i-hero-stale.js :: heroStones': 353`（冻结值不变，函数体未改）；搬出簇内其余函数均 < 120 行不入账 ⇒ 函数债仍 63 个。模块债 9 → 8。
- **数字同步**：模块 92 → 93（`src/08i-hero-stale.js` 入 `sw.js` `MODULES`）；`CACHE` 桶 `suzhou-garden-v90` → `v91`；`srcLines` 51089 → 51121（实测 93 个 src 文件 `\n` 总数）；README / STATUS / STRUCTURE / VERIFICATION / CHANGELOG / DEBT 证据行（批十八）与 00c-ux `DEMO_STATS.srcLines` 一并由脚本同步。
- **怎么验的**：`module-size-guard` ALL PASS（G2 8 个模块、G3 63 个函数全部入账且未增长，模块债少 1）；`import-audit` PASS（93 模块）；`npm run -s check` PASS（93 模块，no-undef 0 错）；`npx eslint src/08-assemble.js src/08i-hero-stale.js` exit 0；`sw-module-unit` 5 pass；`audit-fix-unit` 33 pass；`unit:core` 390 / `unit:light` 245 / `unit:actor` 17 全 pass；`gate-count-sync` / `docs-sentinel` ALL PASS；`npm test` smoke 实测 `[smoke] ALL PASS（57 项）`（日志 `outputs/_diag/smoke-after-herostale-20261218.log`）。真 GPU 全量未重跑。
### 2026-12-18 · 硬化批次十七：`08h-aquatic-fauna`（停栖蜻蜓群 + 荷花费/泳龟/水禽预抽纯声明簇搬家，`08c-aquatic` 1084 → 764 行，第十三笔还清的模块债）

- **`src/08c-aquatic.js` 1084 → 764 行**：把原 L40–367（328 行原文逐字节未改）整簇搬去新模块 `src/08h-aquatic-fauna.js`（350 行 = 头注释 12 + import 7 + 空行 + 原文 328 + 别名导出行 1）：停栖蜻蜓群（`PERCH_WIND` / `PERCH_RIDE` / `PERCH_LIFT` / `perchShowOK` / `setPerchShowOK` / `perchWindOffset` / `makePerchingDragonfly` / `anchorVisible` / `pickPerchAnchor` / `anchorWorldPoint` / `updatePerchingDragonflies` + 私有种子流 `perchRnd`）与纯声明数据表（`lotusSpots` / `LR` / `lrr` / `GLB_LOTUS_STEM_H` / `swimTurtles` / `SWIM_TURTLE_DRAW` / `swimDucks` / `DUCK_ON` / `DUCK_KIND` / `duckRnd` / `DUCK_DRAW` / `DUCK_ORBITS`）。只给 6 个留在余部要用的声明补 `export ` 前缀（`makePerchingDragonfly` / `lotusSpots` / `SWIM_TURTLE_DRAW` / `DUCK_KIND` / `DUCK_DRAW` / `DUCK_ORBITS`）。
- **为什么这么拆 / 有状态随机流怎么处理**：这 328 行全在 `buildAquatic` 之前、是模块顶层的纯声明（常量表、函数、私有种子流），不消费全局 `rnd`/`rr`（铁律 1：顶层只留纯声明）。`LR = mulberry32(20260922)` 与其抽样助手 `lrr` 是**有状态闭包**：定义随簇搬去新模块，`08c-aquatic` 门面 import 回来的是同一函数对象、同一份流 ⇒ `buildAquatic` 里对 `lotusSpots` 的 12 株抽样、对 `SWIM_TURTLE_DRAW` 的 4×2 预抽消耗次数与顺序一位不动。
- **通用短名只以别名转出（踩坑记录）**：`LR` / `lrr` 在新模块里仍以原名 `const` 声明，但文件尾用 `export { LR as LOTUS_RNG, lrr as AQUATIC_LRR };` 转出，门面写 `LOTUS_RNG as LR, AQUATIC_LRR as lrr` 拿回原名。原因：`01c-textures-flora.js` 的 `makeBlueWhiteTex` / `makePalaceSilkTex` 各自在函数块里声明了同名局部 `lrr`（两处不连通的作用域），`07-ground.js` 也有一个；若新模块以原名导出 `lrr`，`import-audit` ②会误判 `01c-textures-flora.js 用到 lrr（08h-aquatic-fauna.js 导出）但没 import`（首跑实测就是这个红，已回滚重来）。改名带前缀后门禁不再把 01c 的局部 `lrr` 当成外部引用。
- **依赖方向与调用方零改动**：`08h-aquatic-fauna.js` 只 import `../vendor.js`、`./00-config.js`（`TAU`/`mulberry32`）、`./01-materials.js`（`WIND`）、`./02-scene.js`（`world`）、`./06d-corridor.js`（`perchingAnchors`）、`./07-ground.js`（`makeDragonfly`）、`./08e-birds.js`（`perchRnd`/`perchingDragonflies`），**不反向 import 08c-aquatic**（无环）。`08c-aquatic.js` 原 L40 处留 8 行门面（6 行注释 + `import { …15 名… }` + `export { PERCH_LIFT, perchShowOK, setPerchShowOK, updatePerchingDragonflies, GLB_LOTUS_STEM_H, swimTurtles, swimDucks };`，不写 `export … from`）：对外 7 名照旧从 `./08c-aquatic.js` 转出，`08-assemble` / `11-loop` / `12-env` / `main` 零改动；其余 8 名只供本文件余部内用、不转出。头 import 收敛：`00-config` 去 `mulberry32`、`01-materials` 去 `WIND`、删 `06d-corridor` 整行、`08e-birds` 去 `perchRnd`（这四个在余部零引用，`slice-deps` 实测）。
- **台账只降 / 销账**：`probe/module-size-guard.mjs` 删 `'08c-aquatic.js': 1084`（764 ≤ 800，销账）；函数债 `'08c-aquatic.js :: buildAquatic': 683`、`'08c-aquatic.js :: separateLilyPads': 210`、`'08c-aquatic.js :: (anon#12)': 156` 留在余部不动；搬出的最大函数 `updatePerchingDragonflies` 73 行 < 120 不入账 ⇒ 函数债仍 63 个。模块债 10 → 9。
- **数字同步**：模块 91 → 92（`src/08h-aquatic-fauna.js` 入 `sw.js` `MODULES`）；`CACHE` 桶 `suzhou-garden-v89` → `v90`；`srcLines` 51059 → 51089（实测 92 个 src 文件 `\n` 总数）；README / STATUS / STRUCTURE / VERIFICATION / CHANGELOG / DEBT 证据行（批十七）与 00c-ux `DEMO_STATS.srcLines` 一并由脚本同步。
- **怎么验的**：`module-size-guard` ALL PASS（G2 9 个模块、G3 63 个函数全部入账且未增长，模块债少 1）；`import-audit` PASS（92 模块）；`npm run -s check` PASS（92 模块，no-undef 0 错）；`npx eslint src/08h-aquatic-fauna.js src/08c-aquatic.js` exit 0；`sw-module-unit` 5 pass；`sound-module-unit` 7 pass（含 08c 源文本断言）；`codeonly-unit` 1 pass；`audit-fix-unit` 33 pass；`gate-count-sync` / `docs-sentinel` ALL PASS；`npm test` smoke ALL PASS（57 项）。真 GPU 全量未重跑。
### 2026-12-18 · 硬化批次十六：`14a-props-craft`（⑤ 香炉 ～ ⑩ 花街铺地整簇陈设几何工厂 + 私有抖动流一起搬家，`14-props` 1299 → 752 行，第十二笔还清的模块债）

- **`src/14-props.js` 1299 → 752 行**：把原 L582–1130（549 行原文逐字节未改）整簇搬去新模块 `src/14a-props-craft.js`（571 行 = 头注释 10 + import 5 + 空行 + 私有抖动流 5 行（原 L21–25 原文，`const jr` → `export const jr`、`const TAU3` → `export const TAU3`）+ 空行 + 原文 549）：`makeCenser`（⑤ 香炉）、竹帘卷放状态机 `setBlindsRoll` / `toggleBlinds` / `blindsRolled` / `blindsRoll` / `updateBlinds` 与 `makeBambooBlind`（⑥）、`makeStationery`（⑦ 文房）、`makeHangingScroll`（⑧ 卷轴挂画）、`WELL_TOP_H` + `makeWell`（⑨ 古井）、`BUCKET_R` / `BUCKET_H` / `BUCKET_HANDLE_H` + `makeWoodBucket`（⑨b 木桶）、`makeWellWindlass`（⑨c 辘轳）、`makeFlowerLane`（⑩ 花街铺地）—— 共 17 个导出名。
- **为什么这么拆 / 私有随机流怎么处理**：这一半只吃 `THREE` / `mergeGeometries` / `mesh` / `box` / `MAT` / `groundHeight` 与私有抖动流 `jr`·`TAU3`（`slice-deps` 实测 top 仅 `TAU3`×1、`jr`×9），不碰留在 14-props 的落点表（`PROP_SPOTS` / `SEAT_SPOTS` / `QIN_LOW` / `GO_PIECE_MESHES` / `STOOL_PROF`）也不碰组装 `buildProps`。`PR = mulberry32(20261005)` 是有状态闭包、全模块只此一份 —— `jr` 的定义随簇搬走（`export const jr`），留在 14-props 的 `makeStoneTableSet` / `makeFlowerStand` / `makeWaterVat` 与搬来的 `makeCenser` / `makeBambooBlind` / `makeFlowerLane` 都经门面拿到同一个函数对象，调用次数与顺序一位未动（`PR` 仍私有）。`TAU3` 同理（留在 14-props 的 `makeFlowerStand` 也用）。
- **依赖方向与调用方零改动**：`14a-props-craft.js` 只 import `../vendor.js`、`./03-factory.js`、`./01-materials.js`、`./05-water.js`、`./00-config.js`，**不反向 import 14-props**（无环）。`14-props.js` 原 L582 处留 4 行门面（两行注释 + `import { …17 名… } from './14a-props-craft.js';` + `export { …同一批 17 名… };`，不写 `export … from`），原 L21–25 处留两行（说明 + `import { jr, TAU3 } from './14a-props-craft.js';`），文件结尾仍沿用原样的双换行（`\n\n`）。`08-assemble` / `08b-figures` / `11-loop` / `16-actors` / `16e-actor-defs` 与探针（`props-guard`、`censer-guard` 动态 `import '/src/14-props.js'`；`_actor-sim/stubs/props.mjs` 读源文本抽 `QIN_LOW` / `QIN_LOW_SEAT`）全部零改动。
- **顺手修的门禁自身缺口（同批、有牙）**：`probe/_codeonly.mjs` 的 `topLevelDecls` 旧实现一行只收第一个声明名 —— 搬出来的 `export const BUCKET_R = 0.095, BUCKET_H = 0.20;` 让 `import-audit` 报「14a-props-craft 用到 BUCKET_H（14-props 导出）但没 import」「14-props import 了没导出的 BUCKET_H」。现改为按**顶层**逗号（括号与字符串/模板字面量里的逗号不切）收齐同行其余 `name =` 声明名；`probe/import-audit.mjs` 的 `declsOf` 改为复用共享 `topLevelDecls`（只取 `export ` 开头的行）；`probe/codeonly-unit.mjs` 补 5 条断言（两名都收 / 对象数组字面量内逗号不切 / 字符串内逗号不切 / 非导出多声明同口径 / 同行多条 idx 相同）。
- **台账只降 / 销账**：`probe/module-size-guard.mjs` 删 `'14-props.js': 1299`（752 ≤ 800，销账）；函数债 `'14-props.js :: makeStoneTableSet': 195` 留在余部不动；搬出的函数最大 `makeFlowerLane` 95 行 < 120 不入账 ⇒ 函数债仍 63 个。模块债 11 → 10。
- **数字同步**：模块 90 → 91（`src/14a-props-craft.js` 入 `sw.js` `MODULES`）；`CACHE` 桶 `suzhou-garden-v88` → `v89`；`srcLines` 51035 → 51059（实测 91 个 src 文件 `\n` 总数）；README / STATUS / STRUCTURE / VERIFICATION / CHANGELOG / DEBT 证据行（批十六）与 00c-ux `DEMO_STATS.srcLines` 一并由脚本同步。
- **怎么验的**：`module-size-guard` ALL PASS（G2 10 个模块、G3 63 个函数全部入账且未增长，模块债少 1）；`import-audit` PASS（91 模块）；`codeonly-unit` PASS（含 5 条新断言）；`mat-key-guard` ALL PASS（91 模块）；`npm run -s check` PASS（91 模块，no-undef 0 错）；`npx eslint .` exit 0；`sw-module-unit` 5 pass；`audit-fix-unit` 33 pass；`audit-selftest` ALL PASS；`unit:core` 390 / `unit:light` 245 / `unit:actor` 17 全 pass；`gate-count-sync` / `docs-sentinel` / `gate-tags-unit` 12 / `ux-pure-unit` 33 全 PASS；`npm test` smoke `[smoke] ALL PASS（57 项）`（日志 `outputs/_diag/smoke-after-propscraft-20261218.log`）。真 GPU 全量对批十六后的树未重跑。
### 2026-12-18 · 硬化批次十五：`01a-surface`（水面反射 / 辅助 pass / 高度雾 / 季节色调登记 / 远山材质整簇搬家，`01-materials` 1183 → 784 行，第十一笔还清的模块债）

- **`src/01-materials.js` 1183 → 784 行**：把原 L9–412（404 行原文逐字节未改）整簇搬去新模块 `src/01a-surface.js`（416 行 = 头注释 8 + import 3 行 + 空行 1 + 原文 404）：`WATER_REFLECT_SHADER`（水面反射 shader 的 uniform 表与 GLSL 主体）、`waterSurface` / `setWaterSurface` / `getWaterSurface`、`auxPass` / `setAuxPass` / `getAuxPass` / `AUX_PASS_HIDDEN`（GTAO 法线-深度辅助 pass 的状态与隐藏名单）、`HFOG` / `setHFogQuality`（高度雾 uniform 登记表与档位降级）、`SEASON_TINT_REGISTRY` / `registerSeasonTint`、`makeDistantMat`（85 行，远山专用 ShaderMaterial 工厂）。
- **为什么这么拆**：这一簇是「全局渲染状态的登记处 + shader uniform 表」—— 只吃 `THREE` / `CFG` / `BOOT` / `bootMark` / `waterNormalTex`，不读 `MAT` 表、也不看 `registry` 的材质计数；而 01-materials 剩下的主体（`_inkTex`、`LAMP_GLOW_TEX`、`MAT` 字面量、`installSurfaceDetail`、`addWind` 风场表）读的是 `MAT` 与 `mulberry32` / `registry`。两类东西混在一个文件里只是历史原因，拆开后两边依赖面都更窄；搬出的簇仍在 `MAT` 之前求值（与原位置同序），`SEASON_TINT_REGISTRY` 仍在 `MAT` 创建之前就绪。
- **依赖方向与调用方零改动**：`01a-surface.js` 只 import `../vendor.js`（THREE）、`./00-config.js`（CFG, BOOT, bootMark）、`./01b-textures.js`（waterNormalTex），**不反向 import 01-materials**（无环；原文件头已约定 01-materials 是贴图段之上的第一层，01b 不依赖 01）。`01-materials.js` 原位 L9–12 留门面：`import { …13 名… } from './01a-surface.js'; export { …同一批 13 名… };`（不写 `export … from`），并在门面后保留 `export { BOOT, bootMark };` 这一行启动计时转出（原 L297；main.js 与 index.html 仍从 `./src/01-materials.js` 取 BOOT / bootMark，路径不变）；头部的 `import { BOOT, mulberry32, registry, bootMark } from './00-config.js';` 去掉了只被搬走段使用的 `CFG`（余部实测 0 处引用，eslint no-unused-vars 否则报错）。探针 `audit-fix-unit`（读源文本找 `installSurfaceDetail` / `[?&]bark=flat`）与 `mat-key-guard`（读 `MAT.<键>`）断言的位置都留在 01-materials 余部，零改动。
- **台账只降 / 销账**：`probe/module-size-guard.mjs` 删 `'01-materials.js': 1183`（784 ≤ 800，销账）；函数债：搬出的 `makeDistantMat` 85 行 < 120 不入账，余部仍只有 `addWind` 114 行（< 120，本就不入账）—— 即本文件前后都没有函数债条目，函数债仍 63 个。模块债 12 → 11。
- **数字同步**：模块 89 → 90（`src/01a-surface.js` 入 `sw.js` `MODULES`）；`CACHE` 桶 `suzhou-garden-v87` → `v88`；`srcLines` 51018 → 51035（01-materials −400、01a-surface +416、门面/转出净 +1 → 实测 51035）；README / STATUS / STRUCTURE / VERIFICATION / CHANGELOG / DEBT 证据行（批十五）与 00c-ux `DEMO_STATS.srcLines` 一并由脚本同步。
- **怎么验的**：`module-size-guard` ALL PASS（G2 11 个模块、G3 63 个函数全部入账且未增长，模块债少 1）；`import-audit` PASS（90 模块）；`mat-key-guard` ALL PASS（90 模块）；`npm run -s check` PASS（90 模块，no-undef 0 错）；`npx eslint .` exit 0；`sw-module-unit` 5 pass；`audit-fix-unit` 33 pass；`unit:core` 390 / `unit:light` 245 / `unit:actor` 17 全 pass；`gate-count-sync` / `docs-sentinel` / `gate-tags-unit` 12 / `ux-pure-unit` 33 全 PASS；`npm test` smoke `[smoke] ALL PASS（57 项）`（实测 `[smoke] ALL PASS（57 项）`，日志 `outputs/_diag/smoke-after-surface-20261218.log`）。真 GPU 全量对批十五后的树未重跑。
### 2026-12-18 · 硬化批次十四：`12l-time-season`（时段/季节两张纯数据表搬家，`12a-presets` 972 → 758 行，第十笔还清的模块债）

- **`src/12a-presets.js` 972 → 758 行**：把原 L420–636（217 行原文逐字节未改）整簇搬去新模块 `src/12l-time-season.js`（227 行 = 头注释 7 + 空行 + `DUSK_WARM` 一行 + 空行 + 原文 217）：`export const ENV_TIME = {…}`（晨/午/暮/夜四档预设）与 `export const ENV_SEASON = {…}`（春/夏/秋/冬四档预设），连同两表之间的季节预设说明注释。两表原本就带 `export`，搬家不改一个字。
- **为什么这么拆**：这两张表是「预设值」本身 —— 一组扁平标量/hex 颜色通道，零 import、零函数、无顶层副作用，只被 12a 剩下的合成规则读取；原 L211 的 `DUSK_WARM`（`?duskwarm=0` 开关，一行 IIFE）全文件只被 `ENV_TIME` 的 `dusk` 档引用一次，随表搬走、在新文件保持私有（不导出）。搬完 12a 972 → 758 行，落入软限 800 内。
- **依赖方向与调用方零改动**：`12l-time-season.js` 零 import，`12a-presets → 12l` 单向、无环；12a 原位只留 4 行门面（`import { ENV_TIME, ENV_SEASON } from './12l-time-season.js'; export { ENV_TIME, ENV_SEASON };` + 两行说明注释），原 `DUSK_WARM` 的位置留一行说明注释。`12-env` / `12e-precip` / `12i-ambient` / `11-loop` / `11c-ux` / `11d-sound` 与九个探针（`env-blend-unit`、`env-nature-unit`、`sound-module-unit`、`random-guard`、`unit-pure`、`env-state-unit`、`shadow-product-gate`、`audit-fix-unit`、`ux-pure-unit`）都仍从 `./12a-presets.js` 取这些名字，零改动。
- **台账只降 / 销账**：`probe/module-size-guard.mjs` 删 `'12a-presets.js': 972`（758 ≤ 800，销账；批十二才把它从 1430 降到 972，这一批把剩下的表搬走后彻底还清）；`'12a-presets.js :: applyWeatherTo': 135` 仍在 12a、保留不动；新文件最大函数为 0（全文件无函数声明），函数债仍 63 个。模块债 13 → 12。
- **数字同步**：模块 88 → 89（`src/12l-time-season.js` 入 `sw.js` `MODULES`）；`CACHE` 桶 `suzhou-garden-v86` → `v87`；`srcLines` 51005 → 51018（12a −214、12l +227）；README / STATUS / STRUCTURE / VERIFICATION 相应数字与 00c-ux `DEMO_STATS.srcLines` 一并由脚本同步。
- **怎么验的**：`module-size-guard` ALL PASS（G2 12 个模块、G3 63 个函数全部入账且未增长，模块债少 1）；`import-audit` PASS（89 模块）；`npm run -s check` PASS（89 模块，no-undef 0 错）；`npx eslint .` exit 0；`sw-module-unit` 5 pass；`unit:core` 390 / `unit:light` 245 / `unit:actor` 17 全 pass；`gate-count-sync` / `docs-sentinel` / `gate-tags-unit` 12 / `ux-pure-unit` 33 全 PASS；`npm test` smoke `[smoke] ALL PASS（57 项）`（实测 `[smoke] ALL PASS（57 项）`，日志 `outputs/_diag/smoke-after-timeseason-20261218.log`）。真 GPU 全量对批十四后的树未重跑。
### 2026-12-18 · 硬化批次十三：`08g-walk-cam`（步行环线 / 机位飞行 / 开场运镜 / 机位表整簇搬家，`08d-tour` 1160 → 608 行，第九笔还清的模块债）

- **`src/08d-tour.js` 1160 → 608 行**：把文件前段原 L19–573（555 行原文逐字节未改）整簇搬去新模块 `src/08g-walk-cam.js`（573 行 = 头注释 9 + import 8 + 空行 1 + 原文 555）：`WALK_ROUTE`（32 个射线实测航点的闭合环线（原注释另记 33 个取样点做了池内断言），HOOKS.walkRoute 发布也随行）、`WALK_PATH` / `buildWalkPath`、`walkPointAt`、`WALKERS` 与 `WALK_SPEED` / `WALK_TURN` / `WALK_STRIDE` / `WALK_BOB` / `WALK_SWAY`，`CAM_FLY` 与 `flyTo` / `cancelCamFly` / `updateCamFly` / 越墙中间点 `wallArcPoint`，`INTRO` 三段开场运镜（`introStart` / `introCancel` / `updateIntro` / `introMaybeAuto` 与三条 introCancel 监听器），`VIEWPOINTS` 与 `buildViewpoints`（211 行）/ 匿名 IIFE（207 行）/ `gotoViewpoint`。留在 08d 的是「带字幕巡游 + ?demo=1 演示动线」（TOUR / DEMO / 字幕 / 驱动状态机，587 行）。
- **为什么这么拆**：前半是「相机与走路」的动力学，后半是两套演示状态机；前半只吃 vendor / 00-config / 02-scene / 05-water / 00c-ux / 03a-names 六个模块，不碰 12-env / 16b / 12h / 12j / 12g，整段搬出后两个文件的依赖面都更窄。新模块不反向 import 08d-tour（无环）。
- **调用方零改动**：`08-assemble` / `08b-figures` / `11c-ux` / `11-loop` / `12-env` / `main` 与探针（`runtime-edge-guard`、`season-demo-guard` 动态 import 08d-tour）仍从 `./08d-tour.js` 取这些名字；08d 原位留门面：`import { …23 名… } from './08g-walk-cam.js'; export { …同一批 23 名… };`（import 后 export 同一批绑定）。门面的 import 排在 08d 自己所有 import 之后 ⇒ ESM 按声明顺序深度优先求值，08g 的模块体（HOOKS.walkRoute 发布 + 监听器注册）仍在原依赖全部求值后、08d 模块体/08-assemble 调 buildWalkPath 之前执行，求值时序逐字一致。
- **台账只降 / 销账**：`probe/module-size-guard.mjs` 删 `'08d-tour.js': 1160`（608 ≤ 800，销账）；函数键 `'08d-tour.js :: buildViewpoints': 211`、`'08d-tour.js :: (anon#8)': 207` 改名到 `08g-walk-cam.js`（函数体原文未动，匿名序号在新文件内仍为 #8；08d 剩余正文无 >120 行函数）。模块债 14 → **13**，函数债仍 63。
- **探针同步**：`probe/_actor-sim/sim.mjs` 的 `SRC08D` 改读 `src/08g-walk-cam.js`（WALK_ROUTE 的 `export const WALK_ROUTE = [` 字面量随簇搬走；08d 门面不再有该字面量）。其余探针经门面动态 import 或只读运行时值，零改动。
- **数字同步**：模块 87 → 88（`src/08g-walk-cam.js` 入 `sw.js` `MODULES`）；`CACHE` 桶 `suzhou-garden-v85` → `v86`；`srcLines` 50984 → 51005（08d −552、08g +573）；README / STATUS / STRUCTURE / VERIFICATION 相应数字。全量门数 148 / 快门 53 / 探针 228 不变。
- **怎么验的**：`module-size-guard` ALL PASS（G2 13 个、G3 63 个全部入账且未增长，模块债少 1）；`import-audit` PASS（88 模块）；`npm run -s check` PASS（88 模块，no-undef 0 错）；`npx eslint .` exit 0；`sw-module-unit` 5 pass；`unit:core` 390 / `unit:light` 245 / `unit:actor` 17 全 pass；`gate-count-sync` / `docs-sentinel` ALL PASS。`npm test`（无头真页面 smoke）57 项 ALL PASS（批十三后的树实跑，日志 outputs/_diag/smoke-after-walkcam-20261218.log）。真 GPU 全量对批十三后的树尚未重跑（前次留档见 STATUS）。
### 2026-12-18 · 硬化批次十二：`12k-gates`（门控 / 节拍 / 余韵整簇搬家，`12a-presets` 1430 → 972 行只降冻结值）

- **`src/12a-presets.js` 1430 → 972 行**：把「叠加特效的统一门控 / 自然节拍门控 / 余韵状态机」整簇（原 L975–1430，456 行原文逐字节未改：`waterSunGates` / `fxGates` / `dewWebGate` / `dewWebLayout` / `FIREFLY_WX` / `natureGates` / `windNature` / `lotusDropK` / `koiBreachRate` / `KOI_SWIM` / `koiSpeedMul` / `koiDepthBase` / `koiCruiseDepth` / `koiBreachWeight` / `koiPitchTarget` / `koiBeat` / `koiOrbitDir` / `soundPlan` / `footstepVoice` / `HUMID_DEFAULT` / `airHumidity` / `aerialFromHumidity` / `LINGER` / `lingerInit` / `lingerReset` / `lingerStep` / `SURFACE_EPS` / `SurfaceGate` / `lingerEff`，连同私有 `_slew` / `_SG_N`）连同 composeEnv 之前上移的三个纯数学小件 `_clamp01` / `_sstep` / `sunAltDeg`（原 L686–692，7 行）一起搬去新模块 `src/12k-gates.js`（471 行 = 头注释 7 + 小件 7 + 空行 + 原文 456，零 import）。仅给原私有的 `_clamp01` / `_sstep` 补 `export` 关键字。
- **为什么这么拆**：这一段只读参数集 `p` 的连续量、不读 ENV、不碰 THREE（文件头 991 行原文口径），与前半的预设表 / 合成规则是两个职责；整簇单向零依赖，可 node 直接单测。搬出后 `12a-presets.js` 仍 972 行 > 软限 800 ⇒ 模块债仍 14 个，但台账冻结值必须只降：`'12a-presets.js': 1430 → 972`（`probe/module-size-guard.mjs`）。函数债仍 63（`applyWeatherTo` 135 留 12a；12k 内最大 fxGates 45 行未入账）。
- **调用方零改动**：`12-env` / `12e-precip` / `12i-ambient` / `11-loop` / `11c-ux` / `11d-sound` 与全部探针仍从 `./12a-presets.js` 取这些名字；12a 原位留门面：L683–687（`import { _clamp01, _sstep, sunAltDeg } from './12k-gates.js'; export { sunAltDeg };`，`_clamp01` / `_sstep` 私有不转出）与 L970–972（`import { …29 个门控名… } from './12k-gates.js'; export { …同一批 29 名… };`）。门面约束：import 后 export 同一批绑定，不写 `export … from`。
- **依赖方向**：12a → 12k，12k 零 import、零反向依赖，无环；12a 顶部的 `bindPresetsEnv(ENV)` 注入机制与求值顺序完全不变（12k 在模块期只定义函数/常量，无顶层副作用）。
- **数字同步**：模块 86 → 87（`src/12k-gates.js` 入 `sw.js` `MODULES`）；`CACHE` 桶 `suzhou-garden-v84` → `v85`；`srcLines` 50971 → 50984（12a −458、12k +471）；README / STATUS / STRUCTURE / VERIFICATION 相应数字。全量门数 148 / 快门 53 / 探针 228 不变。
- **怎么验的**：`module-size-guard` ALL PASS（G2 14 个、G3 63 个全部入账且未增长；12a 972 ≤ 冻结 972）；`import-audit` PASS（87 模块）；`npm run -s check` PASS（87 模块，no-undef 0 错）；`npx eslint .` exit 0；`sw-module-unit` 5 pass；`env-blend-unit` / `env-nature-unit` / `env-state-unit` / `sound-module-unit` / `audit-fix-unit` / `unit-pure` / `ux-pure-unit` 七文件 175 pass 0 fail。`npm test`（无头真页面 smoke）57 项 ALL PASS（批十二后的树实跑，日志 outputs/_diag/smoke-after-gates-20261218.log）。真 GPU 全量对批十二后的树尚未重跑（上次留档见 STATUS「真 GPU 全量留档」）。
### 2026-12-18 · 硬化批十一：`15i-stable-road`（院外两条花街路 + 石灯笼桩位表 / 预建灯整簇搬家，第八笔还清的模块债）

- **`src/15e-stable.js` 1305 → 560 行**：把「院外两条花街路 + 路旁石灯笼」整簇（原 L18–762，745 行原文逐字节未改：`makeStableExitRoad` / `stableRoadLampSpots` / `prebuildStableRoadLamps` / `makeStableRoad`，连同块内原有的 `import { STABLE_ROAD_PTS, STABLE_EXIT_PTS } from './15a-shared.js'`、`import { markArtLicense } from './art-license.js'` 与 `export { STABLE_ROAD_PTS, STABLE_EXIT_PTS }` 三行原样在内）搬去 `src/15i-stable-road.js`（762 行 = 7 行头注释 + 9 行 import 收敛为搬出段真正用到的名 + 空行 + 原文）。源文件只留 `makeStable` 马厩整组，import 收敛为它真正用到的 8 条（去掉只被搬出段用到的 `mergeGeometries` / `mulberry32` / `pavingNormalTex` / `loadAssetOnce` / `ACTIVE_QUALITY` / `renderer` / `world` / `worldLights` / `markCasterBoxDirty` / `box`）。
- **调用方零改动**：`15-stable.js` 门面与 `08-assemble.js` 仍从 `./15-stable.js` / `./15e-stable.js` 取这些名字；`15e-stable.js` 原位留 3 行门面（`import { …六名… } from './15i-stable-road.js'` + `export { …六名… }` 同一批绑定，不写 `export … from`）。
- **台账只降**：`probe/module-size-guard.mjs` 删去 `'15e-stable.js': 1305`（实测 560 ≤ 800，销账）；函数键 `'15e-stable.js :: makeStableExitRoad': 121`、`'15e-stable.js :: makeStableRoad': 511` 改归属为 `'15i-stable-road.js :: …'`（冻结值不变），`'15e-stable.js :: makeStable': 537` 留在原处；新文件 >120 行函数只有这两个已入账键 ⇒ 模块债 **15 → 14**、硬限仍 4 个、函数债 63。`docs/DEBT.md` 两张表重算 + 追加批十一证据行。
- **探针照旧**：`probe/art-license-unit.mjs` ④（蒙古马与院外两条路的打标位置）改读 `src/15i-stable-road.js`，断言本身未改（`markArtLicense(g, 'stable')` 在 `makeStableExitRoad`；`makeStableRoad` 仍不对整组打标）。其余探针无静态读 `15e-stable.js` 源文本的断言。
- **数字同步**：模块 85 → 86（`src/15i-stable-road.js` 入 `sw.js` `MODULES`）；`CACHE` 桶 `suzhou-garden-v83` → `v84`；`srcLines` 50954 → 50971；README / STATUS / STRUCTURE / VERIFICATION 相应数字。全量门数 148 / 快门 53 / 探针 228 不变。
- **怎么验的**：`import-audit` PASS（86 模块）；`npx eslint .` 0 错；`npm run check` PASS；`module-size-guard` ALL PASS（G2 14 个、G3 63 个全部入账）；`sw-module-unit` 5 pass；`art-license-unit` / `sound-module-unit` / `runtime-edge-unit` 50 pass；`npm test`（无头真页面 smoke）57 项 ALL PASS；`unit:core` 390 / `unit:light` 245 / `unit:actor` 17、`gate-tags-unit` 12、`ux-pure-unit` 33、`gate-count-sync`、`docs-sentinel` 全过。真 GPU 全量对批十一后的树尚未重跑。
### 2026-12-18 · 硬化批十：`15h-horse-skin`（马的补件 / 上花纹 / 伪蒙皮整簇搬家，第七笔还清的模块债）

- **`src/15b-horse-rig.js` 1006 → 537 行**：把尾部「给真马补零件 + 上花纹 + 伪蒙皮」整簇（原 L493–964，472 行原文逐字节未改：`taperedTube` / `snapAnchor` / `sideSurfacePoint` / `lowestSurfacePoint` / `HORSE_ANCHOR_APPROX` / `decorateHorseGeometry` / `horseWeights` / `horsePivots` / `bakeHorseShading` / `installHorseRig`——10 个导出名原已带 `export`）搬去 `src/15h-horse-skin.js`（482 行 = 8 行头注释 + `import { THREE, mergeGeometries } from '../vendor.js'` + `import { mulberry32 } from './00-config.js'` + 空行 + 原文）。搬出段只吃这三个外部名，留在原文件的峰群/姿态段不再用 `mergeGeometries` / `mulberry32`，这两条 import 也从源文件去掉。
- **调用方零改动**：`15-stable.js`、`15c-horse-life.js` 仍从 `./15b-horse-rig.js` 取全部名字；`15b-horse-rig.js` 原位留 3 行门面（`import { …十名… } from './15h-horse-skin.js'` + `export { …十名… }` 同一批绑定，不写 `export … from`）。
- **台账只降**：`probe/module-size-guard.mjs` 删去 `'15b-horse-rig.js': 1006`（实测 537 ≤ 800，销账）；函数债 `'15b-horse-rig.js :: applyTinkerPose': 126` 仍在原处照旧入账，新文件无 >120 行函数（decorateHorseGeometry 95 / bakeHorseShading 84 / installHorseRig 84）⇒ 模块债 **16 → 15**、硬限仍 4 个、函数债 63。`docs/DEBT.md` 两张表重算 + 追加批十证据行。
- **探针照旧**：15h 是渲染/装配代码，无探针静态读它的源文本；`art-license-unit` / `sound-module-unit` / `runtime-edge-unit` 复跑通过（50 pass 0 fail）。
- **数字同步**：模块 84 → 85（`src/15h-horse-skin.js` 入 `sw.js` `MODULES`）；`CACHE` 桶 `suzhou-garden-v82` → `v83`；`srcLines` 50941 → 50954；README / STATUS / STRUCTURE / VERIFICATION 相应数字。全量门数 148 / 快门 53 / 探针 228 不变。
- **怎么验的**：`import-audit` PASS（85 模块）；`npx eslint .` 0 错；`npm run check` PASS；`module-size-guard` ALL PASS（G2 15 个、G3 63 个全部入账）；`sw-module-unit` 5 pass；`npm test`（无头真页面 smoke）57 项 ALL PASS；`unit:core` 390 / `unit:light` 245 / `unit:actor` 17、`gate-tags-unit` 12、`ux-pure-unit` 33、`gate-count-sync`、`docs-sentinel` 全过。真 GPU 全量对批十后的树尚未重跑。
### 2026-12-18 · 硬化批九：`11c-feedback`（轻提示 / 反馈出口整簇搬家，第六笔还清的模块债）

- **`src/11c-ux.js` 807 → 664 行**：把 ⑤ 轻提示 / ⑤′ 反馈出口整簇（原 L114–240，127 行：`FEEDBACK_CSS` / `ensureFeedbackCss` / `toast` / `feedback` / `enqueue` / `drain` / `armHide` / `showToast` 与 5 个模块私有状态）连同随 `ensureFeedbackCss` 注入表共用的 `SHORTCUT_CSS`（原 L468–486，19 行 + 1 行说明注释）搬去新文件 **`src/11c-feedback.js`**（157 行 = 7 行头注释 + `import { MOTION } from './00c-ux.js'` + 空行 + 127 行原文 + 空行 + 1 行说明 + 19 行原文）。为什么这样拆：toast 簇只依赖 `MOTION` 一个符号，而 `SHORTCUT_CSS` 与 `FEEDBACK_CSS` 拼在同一张 `<style id="ux-feedback-css">` 里，必须同搬。原文逐字节未改，唯一改动是给原私有的 `ensureFeedbackCss` 补 `export`。
- **调用方零改动**：`11-loop.js` 仍从 `./11c-ux.js` 取 `initUx / copyShareLink / shareUrl / applySharedView / currentSeal`；`11c-ux.js` 原位留 3 行门面（`import { toast, feedback, ensureFeedbackCss } from './11c-feedback.js'` + `export { toast, feedback }` 同一批绑定），并去掉只被 toast 簇用到的 `MOTION` import。依赖方向 `11c-ux → 11c-feedback → 00c-ux`，无环。
- **台账只降**：`probe/module-size-guard.mjs` 删去 `'11c-ux.js': 807`（实测 664 ≤ 800，销账）；函数债 `'11c-ux.js :: initSceneBar': 158` 仍在原处照旧入账 ⇒ 模块债 **17 → 16**、硬限仍 4 个、函数债 63。`docs/DEBT.md` 两张表重算 + 追加批九证据行。
- **探针照旧**：`feedback-guard` 动态 `import('./src/11c-ux.js')` 取 `m.feedback` 经门面可用；`hint-guard` / `runtime-edge-unit` 静态读 `11c-ux.js` 源文本的断言所涉函数（`initViewerM` / `applySharedView`）都留在原文件。
- **数字同步**：模块 83 → 84（`src/11c-feedback.js` 入 `sw.js` `MODULES`）；`CACHE` 桶 `suzhou-garden-v81` → `v82`；`srcLines` 50927 → 50941；README / STATUS / STRUCTURE / VERIFICATION 相应数字。全量门数 148 / 快门 53 / 探针 228 不变。
- **怎么验的**：`import-audit` PASS（84 模块）；`npx eslint .` 0 错；`npm run check` PASS；`module-size-guard` ALL PASS（G2 16 个、G3 63 个全部入账）；`feedback-guard` / `hint-guard` / `runtime-edge-unit` / `narrow-occlusion-guard` 复跑通过；`sw-module-unit` 5 pass；`npm test`（无头真页面 smoke）57 项 ALL PASS；`unit:core` 390 / `unit:light` 245 / `unit:actor` 17、`gate-tags-unit` 12、`ux-pure-unit` 33、`gate-count-sync`、`docs-sentinel` 全过。真 GPU 全量对批九后的树尚未重跑。
### 2026-12-18 · 硬化批八：`06h-hero-stone`（特置太湖石立峰整簇搬家，第五笔还清的模块债）

- **`src/06h-rock.js` 923 → 361 行**：把特置立峰整簇（原 L12–576，565 行原文：横幅注释 + `hash3i` / `vnoise3` / `fbm3` / `segDist` / `surfaceNets` + `makeTaihuHeroGeo`）搬去新文件 **`src/06h-hero-stone.js`**（574 行 = 6 行头注释 + 2 行 import + 空行 + 565 行原文）。为什么整簇搬：`hash3i` / `vnoise3` / `segDist` / `surfaceNets` 只服务这一条 SDF → 网格管线（余下峰群/卧石/驳岸石只用到 `fbm3`）。原文逐字节未改，唯一改动是给原私有的 `hash3i` / `vnoise3` / `segDist` 补 `export`。依赖只有 `THREE` / `TAU` / `mulberry32`。
- **调用方零改动**：`05-water.js` / `06-vegetation.js` / `06j-mist.js` / `08-assemble.js` / `15f-flower-garden.js` 仍从 `./06h-rock.js` 取；`06h-rock.js` 原位留 3 行门面（`import { makeTaihuHeroGeo, fbm3 } from './06h-hero-stone.js'` + `export { … }` 同一批绑定），并去掉只被立峰簇用到的 `mulberry32` import。
- **台账只降**：`probe/module-size-guard.mjs` 删去 `'06h-rock.js': 923`（实测 361 ≤ 800，销账）；函数债键 `'06h-rock.js :: makeTaihuHeroGeo': 438` 随搬家改归属为 `'06h-hero-stone.js :: makeTaihuHeroGeo': 438`（函数体未改、冻结值不变）⇒ 模块债 **18 → 17**、硬限仍 4 个、函数债 63。`docs/DEBT.md` 两张表重算 + 追加批八证据行。
- **探针同步**：`probe/audit-fix-unit.mjs` 两处把 06h 源码桩化写到临时目录的桩链，`00-config` 桩正则改为容忍可选 `mulberry32`、并追加 `06h-hero-stone` 门面桩（`const makeTaihuHeroGeo = ()=>null; const fbm3 = ()=>0.5;`）；断言未放宽，33 pass。
- **数字同步**：模块 82 → 83（`src/06h-hero-stone.js` 入 `sw.js` `MODULES`）；`CACHE` 桶 `suzhou-garden-v80` → `v81`；`srcLines` 50915 → 50927；README / STATUS / STRUCTURE / VERIFICATION 相应数字。全量门数 148 / 快门 53 / 探针 228 不变。
- **怎么验的**：`import-audit` PASS（83 模块）；`npx eslint .` 0 错；`npm run check` PASS；`module-size-guard` ALL PASS（G2 17 个、G3 63 个全部入账）；`audit-fix-unit` 33 pass；`sw-module-unit` 5 pass；`npm test`（无头真页面 smoke）57 项 ALL PASS；`unit:core` 390 / `unit:light` 245 / `unit:actor` 17、`gate-tags-unit` 12、`ux-pure-unit` 33、`gate-count-sync`、`docs-sentinel` 全过。真 GPU 全量对批八后的树尚未重跑。
### 2026-12-18 · 硬化批七：`04a-hall-furnishing`（厅堂陈设整簇搬家，第四笔还清的模块债）

- **`src/04-buildings.js` 858 → 747 行**：把厅堂陈设簇（原 L15–128，114 行原文：横幅注释 + `HALL_FURNISH_ON` + `makeHallFurnishing`）搬去新文件 **`src/04a-hall-furnishing.js`**（123 行 = 7 行头注释 + 3 行 import + 空行 + 114 行原文）。函数体、注释逐字节未改；唯一改动是 `HALL_FURNISH_ON` 的 `const` 前补 `export`。依赖只有 `THREE` / `mesh` / `box` / `MAT` / `HALL_GLOW`。
- **调用方零改动**：`08-assemble.js` / `main.js` 仍从 `./04-buildings.js` 取 `makeWaterPavilion` / `makeCorridor` / `makeYuanxiangHall` 等；`04-buildings.js` 原位留 3 行门面（`import { HALL_FURNISH_ON, makeHallFurnishing } from './04a-hall-furnishing.js'` + `export { … }` 同一批绑定），并去掉只被陈设段用到的 `HALL_GLOW` import。
- **台账只降**：`probe/module-size-guard.mjs` 删去 `'04-buildings.js': 858`（实测 747 ≤ 800，销账）；函数债 `04-buildings.js :: makeYuanxiangHall`（488 行）与 `makeCorridor`（121 行）仍在原处照旧入账 ⇒ 模块债 **19 → 18**、硬限仍 4 个、函数债 63。`docs/DEBT.md` 两张表重算 + 追加批七证据行。
- **数字同步**：模块 81 → 82（`src/04a-hall-furnishing.js` 入 `sw.js` `MODULES`）；`CACHE` 桶 `suzhou-garden-v79` → `v80`；`srcLines` 50903 → 50915；README / STATUS / STRUCTURE / VERIFICATION 相应数字。全量门数 148 / 快门 53 / 探针 228 不变。
- **怎么验的**：`import-audit` PASS（82 模块）；`npx eslint .` 0 错；`npm run check` PASS；`module-size-guard` ALL PASS（G2 18 个、G3 63 个全部入账）；`sw-module-unit` 5 pass；`npm test`（无头真页面 smoke）57 项 ALL PASS；`unit:core` 390 / `unit:light` 245 / `unit:actor` 17、`gate-tags-unit` 12、`ux-pure-unit` 33、`gate-count-sync`、`docs-sentinel` 全过。真 GPU 全量对批七后的树尚未重跑。
### 2026-12-18 · 硬化批六：`01c-textures-flora`（花木/器物/宫灯贴图整簇搬家，第三笔还清的模块债）

- **`src/01b-textures.js` 881 → 529 行**：把尾部花木/器物/宫灯贴图簇（原 L525–881，357 行原文，含其横幅注释）搬去新文件 **`src/01c-textures-flora.js`**（365 行 = 7 行头注释 + 2 行 import + 空行 + 357 行原文）：`makeWillowCurtainTex` / `makePeachPetalTex` / `makeLotusPetalTex` / `makePlumPetalTex` / `makePlumBarkTex` / `makeBlueWhiteTex` / `makePalaceSilkTex` / `makeLampGlowTex` 与 4 个懒缓存 `_peachPetalTex` / `_lotusPetalTex` / `_plumPetalTex` / `_plumBarkTex`（函数体、注释逐字节未改；`export` 关键字原样随行）。只依赖 `THREE` 与 `mulberry32` / `TAU`（局部固定种子，不碰全局随机流 `rnd()` / `rr()`）。
- **调用方零改动**：`01-materials.js` 仍从 `./01b-textures.js` 取这 8 个名字 —— `01b-textures.js` 末尾保留 3 行门面（注释 + `import { … } from './01c-textures-flora.js'` + `export { … }` 同一批绑定）；`01b-textures.js` 前半贴图仍在用 `mulberry32` / `TAU`，两个 import 原样保留（`eslint` 0 错可证无未用导入）。
- **台账只降**：`probe/module-size-guard.mjs` 删去 `'01b-textures.js': 881`（实测 529 ≤ 800，销账）；01b 原本没有 >120 行的带块体函数入账 ⇒ 模块债 **20 → 19**、硬限仍 4 个、函数债 63。`docs/DEBT.md` 两张表重算 + 追加批六证据行。
- **数字同步**：模块 80 → 81（`src/01c-textures-flora.js` 入 `sw.js` `MODULES`，`tools/gen-module-manifest.mjs --write` 重生成）；`CACHE` 桶 `suzhou-garden-v78` → `v79`；`srcLines` 50890 → 50903；README / STATUS / STRUCTURE / VERIFICATION 相应数字。全量门数 148 / 快门 53 / 探针 228 不变。
- **怎么验的**：`import-audit` PASS（81 模块）；`npx eslint .` 0 错；`npm run check` PASS；`module-size-guard` ALL PASS（G2 19 个、G3 63 个全部入账）；`sw-module-unit` 5 pass；`npm test`（无头真页面 smoke）57 项 ALL PASS（贴图与材质全量装配正常）；`unit:core` / `unit:light` / `unit:actor`、`gate-tags-unit`、`ux-pure-unit`、`gate-count-sync`、`docs-sentinel` 全过。真 GPU 全量对批六后的树尚未重跑。
### 2026-12-18 · 硬化批五：`03a-windows`（窗棂与小木作整簇搬家，第二笔还清的模块债）

- **`src/03-factory.js` 856 → 528 行**：把窗棂格心 + 小木作整簇（原 L467–797，331 行原文）搬去新文件 **`src/03a-windows.js`**（344 行 = 8 行头注释 + 4 行 import + 空行 + 331 行原文 + 尾空行）：纹样样条 `latticeSegs_bujunjin` / `zhiLing` / `iceCrack` / `qingStyle` / `denglong`、`LATTICE_STYLE`、`buildLatticeMesh`、`makeRailing`（内部用）、对外 6 个符号 `makeQueTu` / `makeGuaLuo` / `makeJiangnanWindow` / `makeChangChuang` / `makeLatticePanel` / `LATTICE_STYLE` 只补 `export` 关键字，函数体逐字节未改。依赖 `THREE` / `mergeGeometries` / `mulberry32` / `MAT` 及同一工厂的 `mesh` / `box` / `instancedBoxes`（只读，单向 03a → 03-factory，无环）。
- **调用方零改动**：`04-buildings.js` / `15e-stable.js` / `main.js` 仍从 `./03-factory.js` 取这些名字 —— `03-factory.js` 原位保留 2 行门面（`import { … } from './03a-windows.js'` + `export { … }` 同一批绑定）。`03-factory.js` 同时去掉只被搬走段使用的 `mulberry32` import。
- **探针同步（断言一条没动）**：`probe/audit-fix-unit.mjs` 的芯仔/滴水测试改读 `03a-windows.js`（`lattice=qing`、`latticeSegs_denglong(iw, ih, 3, 7)`、灯笼锦段不吃随机流），瓦当与滴水那条 `InstancedMesh(dg, MAT.ridge, drips.length)` 仍读 `03-factory.js`。
- **台账只降**：`probe/module-size-guard.mjs` 删去 `'03-factory.js': 856`（实测 528 ≤ 800，销账）；`03-factory.js :: makeChineseRoof`（317 行）仍在原处、照旧入账 ⇒ 模块债 **21 → 20**、硬限仍 4 个、函数债 63。`docs/DEBT.md` 两张表重算 + 追加批五行为等价证据行。
- **数字同步**：模块 79 → 80（`src/03a-windows.js` 入 `sw.js` `MODULES`，`tools/gen-module-manifest.mjs --write` 重生成）；`CACHE` 桶 `suzhou-garden-v77` → `v78`；`srcLines` 50874 → 50890（`src/00c-ux.js` `DEMO_STATS`）；README / STATUS / STRUCTURE / VERIFICATION 相应数字。全量门数 148 / 快门 53 / 探针 228 不变。
- **怎么验的**：`audit-fix-unit` 33 pass；`module-size-guard` ALL PASS（G2 20 个、G3 63 个全部入账）；`import-audit` PASS（80 模块）；`npm run check` PASS；`npx eslint .` 0 错；`sw-module-unit` 5 pass；`gate-tags-unit` / `gate-count-sync` / `docs-sentinel` / `ux-pure-unit` ALL PASS；`unit:core` 390 pass、`unit:light` 245 pass、`unit:actor` 17 pass；`npm test`（无头真页面 smoke）57 项 ALL PASS（启动分段里 §4 建筑正常装配）。真 GPU 全量对批五后的树尚未重跑（上次留档见 STATUS「真 GPU 全量留档」）。
### 2026-12-18 · 硬化批四：`06j-mist`（雾絮场整簇搬家，第一笔还清的模块债）

- **`src/06j-herbs.js` 844 → 659 行**：把末尾雾絮场簇（原 L658–844，187 行，逐字节原样）搬去新文件 **`src/06j-mist.js`**（200 行 = 头注释 7 行 + 5 个 import + 原文 187 行 + 空行）：`makeMistSpriteTex` / `MIST_WHITE` / `MIST` / `makeMistField`。外部依赖只有 `THREE`、`TAU`、`mulberry32`、`WIND`（`WIND.uWindVec`）、`POND_RADII`、`fbm3`；`WIND` 与 `fbm3` 只被雾簇用到，import 随搬走。
- **调用方零改动**：`06-vegetation.js` / `06b-atmos.js` / `08-assemble.js` / `11-loop.js` 仍从 `./06j-herbs.js` 取这四个名字 —— `06j-herbs.js` 保留门面转出（`import { … } from './06j-mist.js'` + `export { … }` 同一批绑定）。这样做的原因：先试过让 4 个调用方直接改从新文件 import，`08-assemble.js` 本已正好 1019 行（冻结值 1019），多一行 import 即 1020 > 冻结值被 `module-size-guard` G2 判红；改走门面后调用方零差分，`MIST` / `MIST_WHITE` 仍是原对象不重建（可写状态不丢）。该做法与 `06j-herbs.js` 头注释「门面约束：原文件 import 后 export，不写 export … from」一致。
- **台账只降**：`probe/module-size-guard.mjs` 删去 `'06j-herbs.js': 844`（实测 659 ≤ 800，销账）；函数 `makeMistField`（127 行，函数体未改）的归属键由 `06j-herbs.js :: makeMistField` 改为 `06j-mist.js :: makeMistField`、冻结值不变 ⇒ 模块债 **22 → 21**、硬限仍 4 个、函数债 63。`docs/DEBT.md` 由生成器重算（两张表 + 行为等价证据表新增批四行）。
- **数字同步**：模块 78 → 79（`src/06j-mist.js` 入 `sw.js` `MODULES`，`tools/gen-module-manifest.mjs --write` 重生成）；`CACHE` 桶随成员变化 `suzhou-garden-v76` → `v77`（`ASSET_CACHE` 不动）；`srcLines` 50860 → 50874（`src/00c-ux.js` `DEMO_STATS`）；README / STATUS / STRUCTURE（代码地图新增 06j 行）/ VERIFICATION 相应数字；门数口径不变（全量 148 / 快门 53 / 探针 228 / 三层 52·58·38）。
- **怎么验的**：`module-size-guard` ALL PASS（G2 21 个、G3 63 个全部入账未增长，自检 8 项）；`import-audit` PASS（79 模块）；`npm run check` PASS；`npx eslint .` 0 错；`unit:core` 390 pass、`unit:light` 245 pass；`sw-module-unit` 5 pass；`gate-count-sync` / `gate-tags-unit` / `docs-sentinel` ALL PASS；`verify-all --kind=node` 52 道纯 node 门全部 ALL PASS；浏览器行为门：`smoke` **ALL PASS（57 项，64 行日志）**、`mist-guard` **ALL PASS（25 项）**（日志 `outputs/_diag/smoke-after-mist-20261218.log`、`outputs/_diag/mist-guard-after-mist-20261218.log`，本地产物不入库）—— 雾絮场搬到新文件后，夜雾/浓雾远山的像素读数与搬家前同口径全过。真 GPU 全量未重跑（148 道约 90 分钟）；沿用 2026-12-18 02:58 对同树的留档（147 ✓ / 1 ✗，唯一红仍是核显 D3D11 档 `afterrain-guard` 环境性像素偏差，详见 docs/STATUS.md）。
### 2026-12-17 · 工程治理第 2–8 周：减脂（README/CHANGELOG 分卷 + 债务看板）与硬化首批（体量门禁 + 拆 `16-actors`）

**减脂（第 2–4 周）**

- **README 863 → 180 行**：首页只留总览、运行、验证三层表、文档索引；原正文分成五卷（均 active 状态头）：`docs/FEATURES.md`（实现了什么 + 三轴环境 + CDN 基址）、`docs/RENDERING.md`（管线与实测对照）、`docs/STRUCTURE.md`（结构树 + 探针一览 + src 代码地图）、`docs/VERIFICATION.md`（门禁/测试/软渲染注意）、`docs/ENGINEERING-NOTES.md`（工程决策与踩坑）。原「开发计划」归档为 `docs/archive/ROADMAP-2026.md`（archived，只读）。原文备份 `outputs/_diag/README.before-slim-2026-12-17.md`（本地不入库）。
- **CHANGELOG 801 → 202 行**（写入本条目后 231 行）：主文件只留 `[Unreleased]` 最近滚动窗口与最近两版 `[1.3.0]` / `[1.2.0]`，并加「分卷」导航；更早 37 个旧块原样进 `docs/archive/CHANGELOG-2026-12.md`（566 行），`[1.1.0]` 及更早进 `docs/archive/CHANGELOG-1.1.0-and-older.md`（55 行），两者首行 archived 头。`tools/release.mjs --notes` 只解析主文件（`1.3.0`/`1.2.0` 可取），更早版本的说明看归档卷；规则写进 `docs/RELEASE.md` 第六节。
- **债务看板 `docs/DEBT.md`**（新，active）：模块债 22 个（>800 行的 `src/*.js`）+ 函数债 63 个（>120 行的带块体函数）+ 每批纯搬家的行为等价证据表。两张表由 `outputs/_diag/board-debt-20261217.mjs` 从门禁同一份扫描结果生成，可随时重算；人看 `docs/DEBT.md`，门禁只认 `probe/module-size-guard.mjs` 里的台账。
- **发布纪律**：`docs/RELEASE.md` 新增第六节「小步发布与回滚」—— 单次提交约 ≤15 文件 / ≤600 行 diff（纯搬家、行为修改、文档同步分开）；patch 节奏小步发版；回滚 = `git revert` 那批纯搬家 / Actions 重跑上一个好提交 / `CACHE` 升桶清旧桶，回滚后照常跑 `check` 与 `verify --changed`。

**硬化（第 5–8 周首批）**

- **新门 `probe/module-size-guard.mjs`（纯 node，acorn，<1s，第 148 道门，进 QUICK → 快门 53）**：G0 自检 8 项变异负例；软限单文件 ≤800 行、单函数（带块体）≤120 行，硬限单文件 ≤1500 行。超软限的既有条目登记冻结台账，**只许降不许升**：新增超限文件/函数、既有大函数或模块变长 1 行都判红；超硬限条目带到期日 `2027-03-31`（UTC 00:00 起仍超限即红）。函数长度口径 = 结束行 − 起始行 + 1（含签名行，与 acorn 的 loc 一致）；模块行数口径 = `\n` 个数（与 `gate-count-sync` 的 srcLines 同口径）。`--debt` 列全部超限条目、`--ledger` 按当前磁盘生成台账行（只用于还债后调低）。`acorn` 升为显式 devDependency（`package.json` + lock 同步，此前只是 esbuild 传递依赖）。
- **`src/16-actors.js` 6080 → 4649 行**：三批纯搬家，行为零改动，全部只从原文件按行切出并补最少的 import / export：
  - `src/16c-actor-ik.js`（新，292 行，31 个顶层节点）：正堂端坐手臂 IK 与手指姿态 —— `setS` / `handOrient` / `hallArmIK` / `fingerReset` / `curlSigned` / `ikRotateWorld` / `armBaseXOf` / `armBaseZOf` / `handBaseOf` 及其闭包常量。跨模块写的四个模块级 `let`（`_setA` 等）改为导出的 `setArmCtx` / `setSetA` setter（`import-audit` 禁止给导入绑定赋值）；`_poseQ` 仍被 `advance` 当局部别名用，照旧导出。
  - `src/16d-actor-finish.js`（新，769 行，37 个顶层节点）：材质与落位收尾 —— `dyeMaterial` / `silkifyGlbMaterial` / `addGlbSilkMask` / `markLiverySkin` / `actorMeshToHolder` / `makeGroomBelt` / `addMadamFinery` / `settleActor` / `repairLaborerSkin` / `sampleFloor` 系列与 `ARM_DOWN` 等姿态常量。
  - `src/16e-actor-defs.js`（新，410 行，7 个顶层节点）：人物定义表 `DEFS_RAW`（367 行）与它独占的路线/点位常量（`WALK_K` / `LADY_SPOT` / `GARDEN_WALK` / `GARDEN_HOURS` / `LADY_YAW` / `HOST_GREET_PTS`）；`WALK_K`、`HOST_GREET_PTS`、`DEFS_RAW` 由新文件导出后 16-actors 只读引入回原消费点。
  - 探针同步：`probe/runtime-edge-unit.mjs` 读源文本的两处（`swingPose`、`addMadamFinery`）改为到新归属文件读（断言一条没动）；`probe/physics-consistency.mjs`、`probe/visit-carriage-guard.mjs`、`probe/actor-replay-unit.mjs` 仍在 16-actors 里找的东西（秋千常量、`VISIT_PHASES`）原样留在 16-actors。`tools/gen-module-manifest.mjs --write` 已重生成 `sw.js` 的 `MODULES`（78 件）；`CACHE` 桶随成员变化升到 `suzhou-garden-v76`（`ASSET_CACHE` 不动，代码类仍 network-first）。
- **数字同步**：全量 147→148 道门（纯 node 51→52 / logic 58 / pixel 38）、快门 52→53、探针 227→228、模块 75→78；`src/00c-ux.js` 的 `DEMO_STATS.gates` 148、`srcLines` 50860；`probe/ux-pure-unit.mjs` 片尾期望串；README / STATUS / STRUCTURE / VERIFICATION / FEATURES 相应数字。

**怎么验的（均为 2026-12-17 本机输出）**

- 纯 node：`node probe/module-size-guard.mjs` ALL PASS（G1 硬限超限 4 个最大 4649、G2 模块债 22、G3 函数债 63、8 自检）；`docs-sentinel` / `gate-count-sync` / `release-unit`(9) / `gate-tags-unit`(12) / `sw-module-unit`(5) / `codeonly-unit` / `unit-inventory-unit` 全过；`npx eslint .` 0 错、`import-audit` PASS（78 模块）、`mat-key-guard` / `audit-selftest` PASS。
- 行为等价：`unit:core`、`unit:light`、`unit:actor` 全过；`actor-replay-unit` 六条逐帧基线（`ACTOR_SIM_RECORD` 未开、未重录）逐帧一致；`runtime-edge-unit`、`visit-edge-unit`、`visit-carriage-guard` 全过；`verify-all --kind=node` 52 道纯 node 门全过。
- 浏览器全量（真 GPU 留档）：`8662920` 干净 worktree 上 `VERIFY_STRICT=1 npm run verify` 独占跑完 —— ANGLE Intel Iris Xe（D3D11）档 **146/147 绿**，唯一红门 `afterrain-guard`（彩虹横向跨度 81.5% > 72% 上限）在 `GARDEN_GL=vulkan` 拿到 RTX 4060 Laptop 后单跑 **ALL PASS（29 项，跨度 58.9%）** ⇒ 核显 D3D11 档的像素测量偏差，非产品回归；隔离 14 条在真 GPU 下全部 ✓，0 条 ⏸。读数与定性写进 `docs/STATUS.md`「真 GPU 全量留档」；日志副本 `outputs/_diag/baseline-full-20261217.log`（本地不入库）。改后新树（16c/16d/16e + module-size-guard + 文档在位，工作区未提交改动）同法再跑全量：**148 项 147 ✓ / 1 ✗**，唯一红仍是 `afterrain-guard` 且读数与基线逐位相同（跨度 81.5%，Intel Iris Xe D3D11），人物相关门 `runtime-edge-guard` 93/93、`stable-regression`、`figure-audit`、`figure-foot-guard`、`visit-carriage` 34 项、`smoke` 等全过 ⇒ 三批纯搬家无行为回归。日志 `outputs/_diag/verify-full-hardened-20261218.log`（本地不入库）。

**没做完的（留在台账里，不假装完成）**

- `16-actors.js` 仍 > 1500 行（4649）：`advance`（约 965 行）与 `tickVisit`（约 611 行）两个超大函数与 `tickCarriage`、`loadActor` 等仍在原文件；`11-loop.js`（3255）、`08b-figures.js`（2005）、`12-env.js`（1879）等其余 21 个 > 800 行模块未拆。门禁已把「再变长」钉住，后续每批按同一流程还。
- 14 条软渲染隔离项未逐条重评（到期 2027-01-31）；本次全量在 Intel Iris Xe（D3D11）上跑，RTX 4060 档未单独留档。
### 2026-12-17 · 工程治理第 1 周：常驻契约、文档哨兵、CI 不再整组吞红

- **唯一常驻契约 `AGENTS.md`**（84 行，≤200 机器核对）：开工五件套 / 读取 / 改动 / 验证 / 记录 / 并行六段 + 新增删门原子步骤 + 「数字不手写」真值源表。`CLAUDE.md` 改为薄壳（一行指向 + `@AGENTS.md`），不再与其它 LLM 各带一份会漂移的规则。
- **新门 `docs-sentinel`（纯 node，第 147 道门，进 QUICK → 快门 52）**：S1 AGENTS 存在/≤200 行/§0–§6 齐全；S2 CLAUDE 是薄壳；S3–S5 `docs/STATUS.md` 与 `docs/` 顶层首行 `active`、`docs/archive/` 首行 `archived|superseded`、顶层不得再出现 `HANDOFF-*.md`；S6 活文档里的门数口径（N 道门 / N 道检查 / N 道快门 / 探针 N 个 / 场景代码 N 个）必须等于真值且 STATUS 至少一处命中（0 命中不算绿）；S7 `docs/….md` 引用目标存在。自带 14 个变异 + 1 个阳性对照自证不是假绿。`--branch` 额外只读本地 `origin/master` 报领先/落后（落后即红），不联网、不 fetch。
- **文档瘦身**：`docs/` 顶层从 48 篇收敛到 6 篇活文档（新增 `docs/STATUS.md` 一页真实状态 + 原 5 篇活文档补状态头）；43 篇历史（29 篇 HANDOFF + 14 篇过期评审/审计/计划/清单）移入 `docs/archive/`，正文不改，只在首行加 `archived`/`superseded` 状态头；仓库内指向它们的 23 处旧路径同步改到 `docs/archive/…`（含 CHANGELOG 历史条目、src/probe/research 注释）。
- **CI 不再假绿**：`.github/workflows/ci.yml` 的 `browser-logic`（6 分片、SwiftShader 软渲染）撤掉 `continue-on-error`，从 push/PR 改为**只在夜间定时（18:30 UTC）或手动勾选 `browsers`** 时跑（不再让每轮 PR 挂 5 小时超时任务）；push/PR 上唯一阻塞合并的是 `node-gates`。已知仅在软渲染上红的 14 道门登记在 `probe/_quarantine.mjs`（每条 owner / expires / run 证据）：`findQuarantine` 只在失败分支且 UTC 到期日 00:00 前生效，`verify-all` 单列 `⏸ 隔离`（不计失败、也不算通过、退出码不因它们变红，CI 出 warning annotation，Step Summary 多一列「隔离 N」）；到期自动失效照常判红并打 `✗ 隔离已到期`；`VERIFY_NO_QUARANTINE=1` 整体忽略隔离做无豁免验收；纯 node/pixel 门与基础设施（装 Chromium）失败禁止入清单。整组仍保留 `VERIFY_STRICT=1`。
- **数字同步**：全量 146→147、快门 51→52、探针 225→227（新增 `probe/_quarantine.mjs` 与 `probe/docs-sentinel.mjs`）；README 的 56→57 项（smoke 实测）；`src/00c-ux.js` `DEMO_STATS` → `gates: 147, srcLines: 50819`，`probe/ux-pure-unit.mjs` 片尾期望串随之 147；`docs/PARALLEL-WORKFLOW.md`、`docs/SHARE-2026-12-24.md` 旧门数改真值。
- 产品运行时代码零行为变更（`src/00c-ux.js` 仅常量、其余 src 改动只有注释路径）；`sw.js` 未动。
- 验证：`docs-sentinel` 7 契约 + 15 自检 ALL PASS；`gate-count-sync` 7 判据 + 自检 ALL PASS（中途抓到 README 一处 `verify:quick = 51` 与 `DEMO_STATS.gates` 未跟）；`gate-tags-unit` 12/12；`npm run check` PASS；`unit:core` 390 pass；`unit:light` 245 pass；`unit:actor` 17 pass；`audit` PASS；`node probe/verify-all.mjs --kind=node` → ALL GATES PASS ✓（51 道纯 node 门全绿）；`npm test` → `[smoke] ALL PASS（57 项）`。未跑全量 `npm run verify`（浏览器 logic/pixel 门，需独占真 GPU 数小时）——那 14 道隔离项的现状仍以上面 run 为准，本次没有声称它们已修。
- 顺带止血：`preload-manifest-sync` 首轮在纯 node 全量里红，原因是本机 `assets/` 残留两份被 `.gitignore` 忽略、零引用的旧 GLB（`WillowTree.glb`、`TaihuRock.glb`）；G3 反向扫磁盘不看 gitignore，判定为本机残留非回归，已把两份副本移到 `outputs/_diag/deprecated-assets/`（不在仓库内、可移回），门恢复绿，AGENTS.md 资产条与 `docs/STATUS.md` 已记。

### 2026-12-17 · polish24b follow-up：加载页入口不会因错过短提示而丢失

- **修复开园卡住时的唯一入口**：加载页“先用基础版进入”仍只在用户首次主动操作后出现，保持默认安静；出现后不再 2.5 秒自动隐藏，直到用户选择进入或完整开园结束，避免长时间加载时错过按钮后无路可走。
- **回归保护**：`runtime-edge-unit` 验证真实 `showQuickEntry()` 不再安排自动隐藏；`basic-enter-guard` 浏览器路径等待原 3 秒窗口后再断言按钮仍可见，再点击并验证完整 warmBoot。
- 只改入口可见生命周期，不跳过暖编译、不削减场景内容，也不改资源预载判据。

### 2026-12-17 · polish24b：复核 polish24 的 F 键缺陷与片尾快照守卫

- **修 F 键火星不足**（`src/12b-sky.js`）：火星预算开园时定死，原来只有 `?demo=1` 或 `?fw=` 汉字才备 560 颗；非演示会话缺省「2027」只备 190 颗，F 键现场改写汉字时笔画描不出来。改为 `fwSparkBudget()`：凡非探针驱动的会话一律 560 颗；探针下缺省数字仍 190（像素门禁缺省画面逐位不变）。
- **修 F 键白天假成功**（`src/11-loop.js` `fwAskSubmit`）：演示外原来裸设 `setFireworksForce(true)`，白天/雨雪会被 `_fwOn` 否决，却提示「下一发烟花」，force 还挂着到夜里突然开放。改为复用面板「烟花」一键开 `toggleFireworksScene()`（缺夜补夜、雨雪补晴、飞看烟花机位）；已在放则不再切。
- **输入超长不再静默截断**：新增 `fwWordCount()`（00c-ux）；超过 4 字提示「至多 4 个字（现在 N 个）」，输入框下实时显示 `N/4 字`。
- **片尾工作量快照加守卫**：`gate-count-sync` 新增 C8（`DEMO_STATS.gates` = `SUITES.length`；`srcLines` 与 `src/*.js` 实际行数差 ≤3%）及负例 F/G；快照更新为 2026-12-17（srcLines 50823）。commits 不判（CI 浅克隆数不准）。
- 门禁：`runtime-edge-unit` 改写观众出字用例（超长/白天/已在放/演示四分支）并新增火星预算用例；`ux-pure-unit` 补 `fwWordCount`。产品代码仅改上述两处，不升 sw 桶（代码类 network-first，MODULES 清单未变）。

### 2026-12-16 · polish24：复核 1d3d7fc 大屏影院模式 + 现场 WOW 补强（sw v74）

- **补登 1d3d7fc**（大屏影院模式，原提交未写日志、未升桶）：演示 16 站（造园推演 4 拍、自动撒饵、远山飞瀑站、一日光阴 12 秒、秋千站、四季四联画框、流星雨）；停站呼吸运镜；纯代码音景首次交互自动唤醒；快捷键 I 推演 / O 四联 / [ 长曝 / ] 步游；右上角幕次微印；长曝 / 四联存图时同步弹宣纸画框。
- **新站逐个可关**（逃生口，讲者也可按时长裁剪）：`&demoreveal=0` 造园推演、`&demoday=0` 一日光阴、`&demometeor=0` 流星、`&demoquad=0` 四季四联、`&demoswing=0` 秋千、`&demovista=0` 远山飞瀑；`&demodrift=0` 关停站运镜。
- **现场「观众出字」**（F 键）：弹一行输入框，讲者把观众喊的 1~4 个字敲进去回车 ⇒ 跳到终章、下一发烟花就写这几个字（`setFireworksWord`：重描字形点云写回 aTarget，`fireworksFinaleNow`）。演示模式下火星按汉字密度备（560/弹），缺省画面逐位不变。目的：当场反证"这是录好的视频"。
- **片尾工作量一行**：「开工 N 天 · 675 次提交 · 5.1 万行代码 · 146 道自动化检查」——天数按北京时间现算，其余为 2026-12-16 快照（`DEMO_STATS`，00c-ux）。`?demostats=0` 关。
- **推演预热**：线框材质首次画几何要现建边索引、素模要现编译着色器，原来这一下落在第 2 站起飞那一帧；改为开场站停稳 2 秒后离屏（4×4 目标 + overrideMaterial）各画一遍。`?revealwarm=0` 关。
- **观众出字输入校验**：先验证并更新字形，再跳演示站/打开烟花；空输入不再意外触发演出，并保留输入框提示重试。
- **修**：福船帆材质开了 vertexColors 后，扁舟斗笠与 `?junk=v1` 的帆没有 color 属性 ⇒ 按 (0,0,0) 取色全黑；装配时补全白顶点色。
- 字幕措辞：一日光阴实际走 5:36→22:48，「十二时辰浓缩成十二秒」改为「从拂晓到入夜浓缩成十二秒」。
- 门禁：`ux-pure-unit` 新增三项（观众出字清洗、片尾工作量含负例自检、演示站开关逐个可关）。

### 2026-12-14 · polish23：远河扁舟撑篙节律 + 鼓帆浪痕渔火、暮色粉霞、园图收口；花圃 / 夫人首饰收口（sw v73）
> 老黄："远处河流上的摇橹小船给船夫的撑杆加一个有节奏的由高到低的撑船动作，再加上撑杆由低到高的收回动作。"

- **扁舟撑篙**（`src/07b-farwater.js`）：船夫由坐改站在船尾，篙长 1.15 船长（约 3.7m）。一拍四段：举篙近竖 → 落篙入水（高→低）→ 撑到尽（篙最斜、手最低、人前倾）→ 拔篙甩回举高（低→高）。两叶扁舟拍长 4.2s / 4.9s、相位错开；船速随推力起伏（撑时快、收时缓，均值仍为原速）。网格数与几何类型不变。逃生口 **`?boatpole=0`**（回旧版坐姿静篙）。
- 门禁：`runtime-edge-unit` 新增撑篙节律单测（真实 polePose 采样：先由高到低、再由低到高，篙梢入水又出水，首尾无跳变；负例"冻住""不入水"必红）；`farwater-swing-guard` 新增 F5（两根篙在动）+ 自检。
- **远河再一档（C 组）**：帆船鼓帆（帆面中央随风量 windMul 鼓出、阵风呼吸，**`?sail=0`**）；每船船尾一道 V 形淡白浪痕，撑篙那一下更清楚（**`?wake=0`**）；入夜（天光 amb < 0.42）扁舟船头 / 帆船船尾点渔火，河面一道贴水倒影随相机转向、轻晃闪烁（**`?boatlamp=0`**，白天零绘制）。
- **帆船 v2「明清福船」**（老黄：大船像坦克）：旧版平底长方体船身 + 方盒舱读成履带+炮塔。改成首尾起翘的舷弧、高艉楼（出檐屋面）、首窄尾宽+舷口外飘、船中弧顶篷舱、艉舵、三桅梯形硬帆（帆骨横撑、主帆鼓帆）、桅顶小旗；按材质并成 3 个网格，绘制数不增。**`?junk=v1`** 回旧外形。
- **暮色粉霞**（`src/12a-presets.js`）：暮段天幕中腰 skyMid #B4AEAE → #C4A8A0（亮度几乎不变；hillAmb 只读天顶/地平线，远山明暗不动）。**`?duskwarm=0`** 回旧灰。
- **园图收口**（B 组）：马厩框按 15e 矮木栅实际范围重画（x 34.4~45.6、z −6.4~2.7），不再与花圃框重叠；池形 path 加 class `yq-pond`，Y13 按 class 取，不靠"第一条 path"。分享文档、园签注释站数对齐 12 站 / 2 分 34 秒。
- 门禁：`farwater-swing-guard` 新增 F6（鼓帆、浪痕、渔火夜亮午熄）+ 自检。
- 本机复核修正：艉楼屋脊与篷舱朝向归正；帆面细分、固定帆缘，帆骨并入同一曲面的顶点色（仍为三个网格）；浪痕和渔火倒影锚定河面、不再继承船体升沉。`runtime-edge-unit` 新增七项真实几何/逐帧回归，未修版本 7/7 报红、修正后通过；沿用既有单元与门禁入口，不另开孤立验证链。
- 7dc096d 收口：花圃机位补字幕（`season-demo-guard` 名单同步）；夫人首饰加逃生口 **`?finery=0`**；sw.js v72 → v73（7dc096d 改了 src/index.html 未升桶）。

- 园签观景园图新增花圃范围和专属飞行机位；秋千坐姿加长衣摆、压低前襟避免露出裤腿，夫人独有金簪与胸花以强化主仆服饰层级，并补回归检查。

### 2026-12-14 · polish22：园签面板、导赏一键、花信拨盘、园图、雨后挂虹、片尾朱印；演示光阴流转阴影节流（sw v72）
> 老黄：面板随着功能增加越来越繁琐，要美观、与画风融合、快捷、一目了然；WOW 再深挖；控制面板要能一键导览、定点显示。

- **园签**（新模块 `src/11f-yuanqian.js`）：底部一条木签，五个朱印入口 —— 导赏 / 时令 / 观景 / 雅事 / 留影，加「⋯ 设置」。点开是一张宣纸小卡。
  - 卡里的按钮全是**代理**：点它 = 点原面板里同 `data-*` 的那枚按钮。巡游、机位、灯会、天气互斥置灰、快捷键全部沿用原逻辑，状态从原按钮回读（原按钮是唯一真相）。
  - **导赏**：一键开 11（12）站演示 —— 以前只能靠 `?demo=1`。讲者翻页键（→ / PageDown、← / PageUp、Esc）面板开演时同样挂上（08d `demoKeysOnce`，`?demo=1` 路径共用同一份）。
  - **时令**：时辰条（代理 `#hourSlider`）、晨午暮夜、一日流转；**花信拨盘**：十二月花神一圈，按住拖 = 手动光阴流转（阴影走 4Hz 节流，松手补一张）；季节、四季轮转、跟随今日节令；七种天气。
  - **观景**：园图 —— 院墙按 `CFG.garden`、池形直接取 `05-water POND_PTS`（真池形），10 个红点点哪飞哪，近观（匾联 / 题名石 / 主峰 / 厩内）挂在母点下。
  - **雅事**：灯会、烟花、流星雨、彩虹、鱼趣、珠帘六张小卡；**留影**：明信片、分享图、复制链接、四联、长曝光、音景、纯净观景；**设置**：画质四档、全部设置（打开经典面板）、快捷键说明。
  - 园签开时收起右上「佳境速览条」（CSS，节点不删）；原八行面板一枚不少，仍在左下角「游园设置」。窄屏：园签占原佳境条的位置，卡片成底部抽屉，原面板展开时园签让位。演示中 / 纯净观景时隐藏。
  - 逃生口：`?panel=classic`（不挂园签，回 polish21 的样子）。门禁（webdriver）下默认不挂，与佳境条同口径，`?yq=1` 强制挂 —— 既有面板门一个不受影响。
- **演示 WOW**（`src/08d-tour.js`）：
  - ① 开场字幕前缀「今天 12月24日，冬至 · 一候 蚯蚓结。」—— 按观看当天北京日期算，不改场景。`?demotoday=0` 关。
  - ② 片尾钤一方朱印（白文印，1.6s 后"盖"下），印文取 `?fw=` 的汉字 1~4 个，缺省「拙政」；四字印缺省横读（上 国客、下 中心，免得现场读成「中国心客」），`&sealorder=classic` 取传统右列起竖读。`?demoseal=0` 不钤（`?seal=` 已是明信片印文，不复用）。纯函数在 `00c-ux`（demoSealChars / sealOrder），单测 +3。
  - ③ 一场雨的因果：原第七站细雨改成两站 —— 七、春 · 一场雨（暴雨，起风→压暗→落雨）→ 八、雨过 · 天青（雨后初晴 + 彩虹机位）。后面各站序号顺延，共 12 站约 2 分 34 秒。`?demorain=0` 回原来一站细雨。
- 演示⑧⑨站每 0.1s 拨一天，太阳高度随 doy 变 ⇒ applyEnv 几乎每帧拟合 + 重渲 6144² 阴影图（复核 83fbe8e 时指出）。现与「流转▸」同口径：流转期只记 fitDirty，`lapseShadowTick` 按 4Hz 出图；投影物集合变化仍立即补；一站走完 / 翻站 / 停演示各补一张当日阴影（`src/12-env.js` setShadowLapse，`src/11-loop.js`，`src/08d-tour.js`）。
- **演示光阴流转阴影节流**：见下。默认画面、非演示路径不变。逃生口：`?lapseshadow=all`（回到每帧重渲）。

### 2026-12-13 · polish21：12-24 分享 —— 光阴流转、果木物候、花圃常彩、终章烟花写字（sw v71）
> 老黄：在现有场景上升级出彩的部分，比如桃树发芽—桃花—青桃—熟桃，梅花的演变；花圃四季更迭，常绿常彩；再加灯会烟花。

- **桃的一年**（`src/06l-orchard.js` installFruitStages，`src/12g-phenology.js`）：花历新增三条标量 —— 桃花开放度（花期前段是深胭脂小花苞，盛开回原色，谢花时收小）、桃果大小、桃果熟度。坐果从 4 月下旬开始（原来只有 7 月熟桃），青果一路长大，7 月转红。共享材质 onBeforeCompile 注入，链式包装积雪着色。**四季代表日取值都是 1，默认四季画面逐像素不变**，只有拨到中间日子（光阴流转 / 节令 / API doy）才看得见阶段。
- **青梅**：红梅 4 月中坐果、6 月入梅转黄（"黄梅时节家家雨"）；腊梅不结梅子（蜡梅科）。新材质 MAT.plumFruit，登进存在性表与合并跳过表；种子流 R3 独立，红梅原有枝花苞叶逐字不变。
- **花圃补档**（`src/15f-flower-garden.js`）：补四种苏州宅园常见花，填掉 2 中~3 中、5 月、8 下~9 月三段空档：迎春（牡丹台两端）、芍药（W·E 两团，牡丹之后）、玉簪（北墙下墙阴）、秋海棠（SW·SE 两团）。独立流 prng2，原有每一株位置颜色不变。新单测：一年 36 旬里每一刻至少一种花在盛期。
- **演示 +4 站**（`src/08d-tour.js`）：⑧ 光阴·一树桃（2/10 → 8/9，18 秒）、⑨ 光阴·花圃一年（24 秒），字幕实时显示「月日 · 节气 · 七十二候 · 花事」；⑩ 终章·上元灯火（灯会 + 烟花，第一发即彩蛋）；⑪ 片尾大字卡。演完停在终章画面，Esc 才收。
- **讲者控制**：PageDown/→ 下一站、PageUp/← 上一站；`&hold=1` 每站停住等翻页。演示期间字幕随屏宽放大。
- **烟花彩蛋可换字**（`src/12b-sky.js`）：`?fw=字`（1~4 字，汉字按字宽重排字距、4 字整体缩 0.78），缺省仍是「2027」。
- 逃生口：`?fruitstage=0`（不注入阶段着色、不建青梅）、`?garden2=0`（不建四种补档花）。
- 布局指纹：新增实例网格（青梅、四种花）⇒ layout-fingerprint 需本机 `--update-baseline` 重标（有意变更）。

### 2026-12-13 · polish20：复核 301315a —— 两道门被拔了牙、一处解释不成立、一处桌面误伤（sw v70）
产品画面不变。
- **koi-ripple ②**：「事件间隔中位」原是三窗各取中位再平均（每窗 14~18 个间隔），文件头早警告过不要这样做（cycles 那条照做了，gaps 漏了）。改为跨窗汇总原始间隔，取单一中位（n≈45）。全量那次 FLAKY 2.97s 的真因在这里；样本量闸门保留。
- **festival ④b**：上一轮改为「中位 < 1600」后，偶发尖峰要过半帧都变重才会红。按原注释给的路子，补一条**最坏帧**判据。顺带修一处：composer 中位那段字符串写在了 `check(...)` 括号外，被丢掉了。
  ⚠️ **这一版的判据量错了对象（2026-12-14 复核修）**：它写着"只量 main、排除按需反射那一趟"，但水面反射是 `onBeforeRender` 在 `composer.render()` **内部**起的，整场景重渲一遍全记在 main 里。实测反射帧 1634 / 空载帧 956，差的 678 就是那一遍全场景 ⇒ 判据实际量的是"这一帧轮没轮到反射"，连跑三次 1634 / 1635 / 1464（红两次）。
  现在的做法：钩子额外记 `refl`（水面 `userData.reflectCount` 的帧内增量），统计统一收进 `__fg.stat()`，④b 判**剔掉反射帧后的最坏值**（实测 1129 / 上限 1600，余量 29%），并断言前提（反射帧 ≥10、空载帧 ≥25，防"反射没跑就量了个平凡值"）。"灯会整体变重"仍由 ④ 的中位判据守，两条分工不重叠。
- **macaw-wing ④**：之前「一阶跟随到不了 0」的解释不成立（从 0.30 收翅 0.2s 后残差约 0.002）。真因是过渡期只扣了每只鸟**第一次** rest 的 0.2s，之后每次 flutter/hop → rest 都没扣。改为按每段 rest 的起点计时，判据恢复为**峰值 ≤ 0.06**。
- **desktop-quality 锁档**：探针下 QOS_IMMUNE 恒真，sample() 首行就 return；而且改档只 queue、等帧首 flush 才落地，所以锁档断言恒真。新增调试面开关 `__garden.qosLiftImmune(v)` 与 `qosFlush()`（只改 st.active 的推导，产品路径恒为 false），并补一条正例臂：自动模式喂低 fps 必须真降档。`qualityState()` 增加 `pendingLevel`、`immuneLifted`。
- **preload ①**：280a775 之后本地臂 A 必然跳过，① 只剩臂 C 的负例，没人看守产品是否真在合并。新增臂 D：与臂 C 同一条限速链路，但不撤合并，下载段中位间隔必须 ≥ 250ms。
- **revealFloaters 限窄屏**（`src/11c-ux.js`）：3f601f5 的浮层让位不分版式，桌面上一开面板佳境条也会被折起，而桌面版式里两者本不重叠。改为只在 `(max-width:768px), (hover:none)` 下生效，与 index.html 的窄屏 @media 同一条（breakpoint-sync 通过）。逃生口：无需。桌面行为回到 3f601f5 之前。
- **分享文档**：补手机低档链接 `?demo=1&tier=low` 和真机 `?selftest=1` 报告说明；门数 137 → 145。
- fireworks 上界 6.0s 不改：它只是取样窗，超窗后由可辨判据判红，不会造成假绿。

## [1.3.0] - 2026-12-03

### 2026-12-03 · 红门闭环与门禁口径校正（第 5 批）
- 修复：马厩后花圃竹篱笆冬天不积雪。`fenceMat` 从 `MAT.bambooA` clone 时把源材质的 `userData`
  整体浅拷过来，`snowInstalled` 一出生就是 true，晚注册补装（`registerWeatherRoles`）在
  `installSnow` 首行守卫就被骗过 ⇒ 篱笆进了雪表却永远收不到注入。clone 后显式清标记再登记
  （结构性纪律：任何从雪表材质 clone 出的新材质都要清）。
- 门禁 `weather-coverage` G4 抓到上述缺陷；`layout-fingerprint` 重标基线（上一批加花圃 18 条新几何忘了同步）。
- 门禁 `context-restore` 口径校正：三条判据。①场景图去重 geometry uuid 跨轮**完全相等**
  （确定性判据，实测 841 纹丝不动）；②`renderer.info` 回填量波动 max−min ≤ 16
  （上下文恢复时 three 把 info 整个换新对象重数，回填量天然抖 3~9，不能当泄露判据）；
  ③不超过丢失前基线 + 2 原样保留。旧判据"第 1→3 次恢复间不增长"在 info 归零语义下结构性假红。
- 门禁 `postrain` 采样方式修正：16 个滴水点各停 1.2~4.7s，固定 3 组采样会撞上"全在歇"量到 0px；
  改为先等到有滴落到檐下高度再冻结量（判据不动）。
- 门禁 `sky-layer` 闪电帧自检 1LSB 抖动判偶发。

### 2026-12-02 夜 · 锦鲤游姿与马厩后花圃（第 4 批）
- 锦鲤游姿：删掉与运动无关的点头正弦（`rotation.z = sin(t*4)*0.1`，模型前向 +x ⇒ 那是俯仰）；俯仰改由真实速度推出（上浮抬头、下潜低头，限 ±19°），转弯向内微倾（±7°），内层模型绕头后 0.18m 支点摆尾，频率 / 幅度随"发力—滑行"变化（1.1~2.6Hz）。欧拉序改 YZX。
- 锦鲤深度：每条鱼一个巡游深度基值（水面下 0.20~0.30m）+ 两段慢正弦潜浮（全程 0.13~0.37m，不露背、不触底；旧版恒 0.12m 贴水皮）；越深越偏池水色（≤22%，逐鱼克隆材质）。冒头改为深度插值（上浮 40% · 停留 15% · 下潜 45%，全程 4.6s），不再水平升降。
- 锦鲤路径：奇数号轨道顺时针、相邻同心轨道对向而行；巡游速度两段慢正弦调制（均值 1，平均周期不变）；轨道半径慢摆两段叠加，仍在 koi-orbit 扫描的 j∈[0.66,1.06] 内。
- 涟漪频率：实测原来锦鲤 25 组/分 + 泳龟 17.5 组/分（池面约 1.4s 一组）。KOI_BREACH floor 14→40、spread 78→160（11 条 ≈ 5.5 次冒头/分），每次冒头只在破水时起一组 2 圈（原出水 3 圈 + 入水 3 圈）。koi-ripple-guard 按新设计同步水位（事件 / 落圈 3~8 次/分 1:1、间隔中位 ≥4s、短间隔 <60s、单组事件 ≥90%、负例等 210s 量 120s）。纯函数在 `src/12a-presets.js`（KOI_SWIM 等），env-nature-unit +5 条。
- 新增马厩后花圃 `src/15f-flower-garden.js`（模块 69→70，sw 缓存 v53）：与马厩场院同面阔 14.8m、进深 10m（x 32.6~47.4，z −7.9~−17.9）；竹篱三面 + 南面竹拱门、青砖人字纹十字甬路、中心卵石海棠纹花台（小湖石 + 两只石鼓凳）、青砖砌边四畦 + 篱下花带。四季换花：春 二月兰铺底 + 牡丹；夏 萱草 / 凤仙对角分畦 + 篱下蜀葵；秋 四色菊 + 鸡冠花镶边；冬 休圃覆土 + 山茶 6 株 + 花台一圈水仙。花期在 `src/12g-phenology.js` 新增 9 条 garden* 曲线（env-phenology-unit +1 条）。私有随机流，不吃全局 rnd。
- 新增人物：夫人（madam）携丫鬟（maid）在花圃赏花，共用 fig-lady.glb（夫人 1.62m 淡胭脂、丫鬟 1.50m 淡青）。只在晴天出现：春 8:30~17:00、秋 9:00~16:30、夏 6:30~9:30 与 17:00~19:00（避开暑热），冬季休圃不来。夫人沿花圃路网缓行、每处停 5~10s；丫鬟随行于右后方（`tickFollow`）。到访重播基线重录 5 份：去掉新增两人字段后与旧基线逐帧一致（`outputs/_diag/replay-diff-2026-12-02.mjs`）。

### 2026-12-02 晚 · 执行效率与界面（第 3 批）
- 效率：马车到访期间缰绳 / 拴绳每帧零分配（`src/15d-carriage.js` 的 `updateTravelBridles`）。原来每帧约 250 个临时对象（每马每侧一条新 CatmullRomCurve3 + 27 次新向量 + 27 次 clone）；现在曲线常驻、只改两端控制点，采样写模块暂存向量；当帧不可见的那组线不写顶点。数学逐项相同（同曲线类型、同采样、同下垂，node 对拍最大差 0）。
- 效率：import-audit 97s → 8s（质量体检 E-05）。`probe/_codeonly.mjs` 的 `codeOnly` 按源码全文记忆化，新旧输出逐字节一致。
- 界面：支持刘海 / 圆角 / 手势条。`viewport-fit=cover` 让画布铺满整屏；方印面板、标题、统计、字幕、速览条、禅模式退出钮、行走提示、景名卡都按 `env(safe-area-inset-*)` 内收，写法一律 `max(原值, 安全区+间距)`，桌面与无刘海设备位置逐项不变。
- 交互：快捷键速查表（按 ?）补齐 5 组早已生效但没列出的键：5~9 导览机位、`,` `.` `'` `/` 看梅与马厩机位、`;` 流星雨、Shift+1~4 画质、? 本身；表加限高与内部滚动，横屏手机不再顶出屏。
- 界面：新手引导气泡（`src/11-loop.js`）与加载页「先用基础版进入」也按安全区内收，无安全区时仍是 16px / 18px。
- 新门禁 `probe/safe-area-guard.mjs`（logic，约 5 秒，不启动 3D）：①无安全区时 3 种视口下控件位置与改前逐项相同；②用 CDP 模拟 iPhone 横 / 竖屏安全区，控件整盒不进刘海与手势条；③负例：挖掉安全区规则后必须红。门禁 129 → 130（logic 48 → 49）。

主题：收敛 CI 红门 + 修好发布流水线（不改产品代码与任何判据数值）。

### 修复
- **发布流水线不可用**：`release.yml`（bc61d21 重写版）引用了不存在的 `npm run test:visual`、`probe/selftest-browser.mjs`、`probe/production-pwa-guard.mjs`，且丢了 build job 的 `outputs` 与「检出指定 tag」——推 tag 必红、手动补发会检出 master。恢复 b3dd4ca 的 build → deploy → release 三段式，保留「动态值只经 env 进 shell」「tag 先按 vX.Y.Z 校验」两项加固，并补跑 eslint / unit / 纯 node 门。
- **logic 浏览器门的等待上限没接 `HARK_TIMEOUT_SCALE`**：50 道 logic 浏览器门里 44 道把 `timeout` / `setDefaultTimeout` / 轮询截止写成裸数字，CI #144 的 40 条红里约 30 条就是这些裸上限（SwiftShader 开园 160~380s）先到。统一改为 `scaleMs(N)`（141 处 + 巡游/预载/PWA 三处轮询截止）；只放大"最多等多久"，<25s 的响应时限判据不动。
- `turtle-wake-guard` ③ 冬季静默是**探针时序问题**，不是产品回归：原探针等 `ENV.t>=1` 时把超时吞掉，软渲染上季节过渡要走几分钟墙钟，沙箱复现进窗时 `ENV.t=0.50`、龟仍可见 ⇒ 30s 落 7 圈。改用产品的 `settleEnv()` 立刻落位并显式判前提，复现转绿（0 圈）。② ④ 频率判据在帧率 <10fps 时被帧率封顶（0.11fps 下默认/旧间隔 12.7/12.4 次/分），改为打印「不可判」不计入结论，真 GPU 下逐字不变。
- `gl-warning-guard` 白名单补 ANGLE OpenGL 后端的驱动 **Performance** 类提示（`GL Driver Message (OpenGL, Performance, …)`）；GL 错误与其它类别 warning 仍零容忍。

### 文档
- 真机验收清单新增 2.6 触控可达性（单手可达、行走双区、刘海 / 手势条、边缘返回）、2.7 帧时间 p95 基线采集流程（`?selftest=1` → `perf-budget --update/--check`，三类设备各至少 2 台）、2.8 长时观察（`?health=log` 记第 1/5/15 分钟 p95）。
- 新增 `docs/archive/HANDOFF-2026-12-02.md`：本轮 CI 收敛交接、未定性红门清单与下一步。

### 变更
- `walk-real-guard` 岸线段：键盘行走没被拦时，改用 `HOOKS.walkMove` 按 0.08m 子步（= update 每帧拆的步长、同一个 move 碰撞函数）推进，与帧率解耦；判据不动。SwiftShader 本机实测 78 步后在 z=18.52 被拦、未入池、过月洞门，ALL PASS（与历史真 GPU 记录 z≈18.48 一致）。
- `koi-feed`、`koi-ripple-guard` 由 logic 改标 pixel：判据是墙钟实时窗口（1s 内饵落水、3s 转向、破水次/分），CI 软渲染 0.1~0.2fps 下窗里没有一帧（#144/#146：饵落水 @-1ms、破水 0 次）。判据不动，在真 GPU 层跑。logic 浏览器门 48 道 / pixel 38 道。
- `perfFlags` 改用 URLSearchParams（质量体检 L-04）：值按 URL 规则解码，`?warm=%70ar` 生效；片段不参与；重复参数仍取第一个。
- GitHub Actions 升到 Node 24 版本：checkout / setup-node / upload-artifact / download-artifact 均 @v5（消除 Node 20 弃用告警）。
- 质量体检文档补记：Q-01（天象灯光仲裁）、Q-02（S 弯茎法线，待人眼）已在 f2f4d2d 落地，L-04 本次修复。
- `warmboot-guard` 由 logic 改标 pixel：主判据是按 GPU 档位定的首帧绝对毫秒预算，SwiftShader 上实测 24.8s，与回归无关；本机真 GPU 全量 verify 照跑，判据不动。
- README：门数 95 → 129、模块数 26 → 69（目录树）/ 68 → 69（验证表），新增「门禁分层」一节写明 node / logic / pixel 三层的运行位置与结论效力。

### 门禁
- `gate-tags-unit` ⑥：logic 浏览器门里 ≥25s 的裸等待上限直接判红。
- `release-unit`：ci.yml / release.yml 引用的 `npm run` 脚本与 `node probe|tools/…` 文件必须真实存在。
- `gate-count-sync`：补认「门禁 **N 道**」写法；新增 C5「场景代码 N 个模块」= `src/*.js` 实数。

## [1.2.0] - 2026-11-29

基线：origin/master `43dd4f4`（1.0.0）。本版在 1.1.0（polish3 + polish4）之上合入 polish5，详见 `docs/archive/HANDOFF-2026-11-29-polish5.md`。
主题：能自动化的全部自动化——推送即跑 CI、打 tag 即发布、手机打开一个链接即自测。

### 新增
- 真机 / 真 GPU 一键自测页 `?selftest=1`（`&min=3` 缩短）：固定 夏 · 午 · 晴巡游 6 个机位约 10 分钟，
  采集设备 / GPU / DPR / 画质档、每分钟 p50 / p95、后段对前段的 p95 漂移（发热降频代理）、长任务、`__garden.health()`、
  GL 丢失、错误、内存；结束给中文结论与「复制报告」/「下载报告」。不加参数时不加载、零开销；零网络。
- `probe/perf-budget.mjs`：按 desktop-gpu / ios / android-low 由自测报告生成 / 检查 p95 预算；
  基线 `probe/_baseline/perf-budget.json` 先占位（`pending-device-data`，只提示不判红）。
- 发布流水线 `.github/workflows/release.yml`：推 `v*` tag（或手动）⇒ node 门 → build:prod → 部署 GitHub Pages → 发 Release（附 dist zip，说明取本文件）。
- 发版脚本 `tools/release.mjs`：校验 CHANGELOG 有段、package / lock 版本一致、工作区干净、tag 未占用，再打 tag。
- `docs/RELEASE.md`（Pages / 分支保护一次性设置 + gh 一键命令）、`docs/archive/给本机AI的指令.md`。

### 变更
- CI：推送到任意分支即跑全部纯 node 门 + build:prod + 全部 **logic** 浏览器门（ubuntu + SwiftShader，6 分片并行）；
  **pixel** 类门（依赖 GPU 像素或本机基线）只在手动触发 / PR 打 `browser-gates` 标签时跑。
  每道门在 `probe/_gate-tags.mjs` 打 logic / pixel 标签（单测保证不漏）；红门输出 `::error` 注解，汇总表写进运行页摘要。
- verify-all：新增 `--tag=` / `--kind=` / `--shard=i/n`；`HARK_TIMEOUT_SCALE` 同比放大测量预算（缺省不变）。
- 探针 harness：新增 `scaleMs` / `TIMEOUT_SCALE`（`HARK_TIMEOUT_SCALE`），只放大"最多等多久"，不动判据。
- `context-restore-guard`：软渲染下改用 tier=low、静置 30 帧（SwiftShader 下 tier=high 开园 >12 分钟）；真 GPU 不变。
- sw.js 应用壳 v50 → v51（新增模块 `src/00e-selftest.js`）。

## 历史分卷

- [2026-12 上半（未发布滚动窗口外）](docs/archive/CHANGELOG-2026-12.md)
- [1.1.0 及更早（含 1.0.0）](docs/archive/CHANGELOG-1.1.0-and-older.md)

更早的未发布条目与 1.1.0/1.0.0 已原样移入分卷；`tools/release.mjs --notes <ver>` 只解析主文件，查旧版本说明请看分卷。
