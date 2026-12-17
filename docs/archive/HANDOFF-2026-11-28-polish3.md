<!-- status: archived · last-verified: 2026-12-17 · owner: Hark -->

# HANDOFF 2026-11-28 · hark/polish3（拆大循环 · 单元分组 · 探针服务器统一 · 性能 A/B · 上下文恢复 · 生产构建）

基于 origin/master `43dd4f4`，本分支 8 个提交（含本文件）。全程只跑了纯 node 门；**浏览器门一道都没跑**，见第四节。

## 一、提交清单

| 提交 | 说明 |
|---|---|
| `baba8f0` | 拆大循环①：音景闭包整块从 11-loop 移出为 `src/11d-sound.js`（`createSoundscape` 工厂，零随机消耗、活绑定走取值函数），配 `sound-module-unit`。 |
| `7fe1ac9` | 拆大循环②：明信片队列移出为 `src/11e-postcard.js`，11-loop 原位建实例并保留同名导出包装，配 `postcard-module-unit`。 |
| `03441cf` | 单元清单分组收口：`npm run unit` = `unit:core → unit:light → unit:actor`，漏登记 / 错组 / 未进 verify-all 均由 `unit-inventory-unit` 报红。 |
| `8942325` | 存量探针静态服务器统一第一批：分类表 `probe/_static-inventory.mjs` + 8 个普通静态探针迁到 `_harness.makeStaticServer`，配 `static-migrate-unit` 证逐字节等价。 |
| `c3c1c03` | 固定条件性能 A/B 脚本 `probe/perf-ab.mjs`（本机独占跑，只写 outputs/）+ 纯函数单测 `perf-ab-unit`。 |
| `d811e72` | WebGL 上下文恢复协调者 `src/00d-ctx.js` + 恢复矩阵浏览器门 `probe/context-restore-guard.mjs`，逃生口 `?ctxrestore=0`；配 `ctx-restore-unit`。 |
| `166370b` | 第 4 批生产模块构建：`tools/build-prod.mjs`（src 逐模块 esbuild 压缩、保留 ESM 图）→ `dist/`，`dist/manifest.json` 记 sha256，`dist/sw.js` 的 CACHE 加构建哈希后缀；`probe/build-prod-unit.mjs` 进 unit:light / verify-all SUITES / QUICK。 |
| （本提交） | 本交接文档。 |

## 二、新开关与新命令

- `?ctxrestore=0`：关掉上下文恢复协调者，回到 2026-10-30 的旧接线（各模块自己挂 restored 监听）。缺省、`=1`、拼错一律视为开启。
- `npm run build:prod`（= `node tools/build-prod.mjs`）：输出到仓库根 `dist/`（已 gitignore）。
  - `--out <dir>` 改输出目录（拒绝落在源码根、其祖先或 src/assets/vendor/probe/tools/docs/icons 里）；`--quiet` 只打印输出路径。
  - 拷贝口径 = sw.js 的 SHELL + MODULES + GLBS，加 `assets/manifest.json` 的懒加载件与 `vendor/draco/`。
  - esbuild 参数：`format:'esm'`、`minify`、`charset:'utf8'`、`keepNames`、`legalComments:'none'`，不设 target（不降级语法）。逐模块 transform，**不打单包**，import 路径原样保留。
  - `vendor.js` 原样拷贝（本身已是压缩产物）；`dist/sw.js` 只把 `CACHE` 改成 `suzhou-garden-v50-<buildHash>`，其余与源码 sw.js 逐字一致；`ASSET_CACHE` 不变（模型不重下）。
  - 源码 sw.js 与开发入口行为不变。
  - 只用相对路径，可部署在任意子路径。

## 三、新文件

- `src/11d-sound.js`：音景工厂（自 11-loop 搬出）
- `src/11e-postcard.js`：明信片队列（自 11-loop 搬出）
- `src/00d-ctx.js`：WebGL 上下文恢复协调内核
- `probe/_static-inventory.mjs`：探针静态服务器分类表（PWA / FAULT / DEV / MIGRATED）
- `probe/perf-ab.mjs`：固定条件性能 A/B
- `probe/context-restore-guard.mjs`：上下文恢复矩阵浏览器门（新门，**从未跑过**）
- `tools/build-prod.mjs`：生产模块构建
- 配套单测：`probe/sound-module-unit.mjs`、`probe/postcard-module-unit.mjs`、`probe/static-migrate-unit.mjs`、`probe/perf-ab-unit.mjs`、`probe/ctx-restore-unit.mjs`、`probe/build-prod-unit.mjs`

其它变化：
- unit 拆成 core / light / actor 三组（actor 组独占 `--import ./probe/_actor-sim/register.mjs` loader）。
- sw.js `CACHE` 从 `suzhou-garden-v47` 升到 `suzhou-garden-v50`；`ASSET_CACHE` 仍是 `suzhou-garden-assets-v23`。
- verify-all：SUITES 118 道、QUICK 35 道；README 门数已对齐（gate-count-sync 绿）。

## 四、本机浏览器门（独占跑，本批一道都没跑）

    # 0. 先确认纯 node 门仍绿
    npx eslint . && npm run unit && npm run check && node probe/import-audit.mjs && node probe/gate-count-sync.mjs && node probe/preload-manifest-sync.mjs && node probe/draw-estimate.mjs --check

    # 1. 8 个已迁到公共 harness 的门（验证迁移不改行为）
    node probe/verify-all.mjs --gates=fresnel-guard,fixed-timestep-guard,pmrem-env-guard,desktop-quality-guard,duck-guard,censer-guard,gl-warning-guard,longexposure-guard

    # 2. 新门：上下文恢复矩阵（从未跑过，阈值可能需要校准；先单跑看数）
    node probe/context-restore-guard.mjs
    # 对照：带逃生口时旧接线应仍能工作（门内若有对应用例）

    # 3. 拆大循环 / SW 升版相关
    node probe/smoke.mjs
    node probe/pwa-cache.mjs
    node probe/verify-all.mjs --gates=pageerror-guard,layout-fingerprint,postcard-season-guard,longexposure-guard,sound-guard

    # 4. 性能 A/B（本机独占，关掉其它负载）
    node probe/perf-ab.mjs                                    # 默认：基线 vs warm=par / precompile=1 / instancing=0 / animlod=0 / postfx=full
    node probe/perf-ab.mjs --runs=7 --sample=10 --warmup=4 --variants=instancing0,animlod0
    node probe/perf-ab.mjs --width=1920 --height=1080 --dpr=2 --tier=mid --time=dusk --weather=rain --season=autumn --view=bridge
    # 输出：outputs/perf-ab/perf-ab-<时间戳>.json（outputs/ 已 gitignore），控制台打印对照表

    # 5. dist 版：静态服务 + 离线 + 子路径 + 升级换桶
    npm run build:prod
    mkdir -p /tmp/garden-sub && ln -sfn "$PWD/dist" /tmp/garden-sub/garden
    python3 -m http.server 8090 -d /tmp/garden-sub
    #   a) 打开 http://localhost:8090/garden/ （子路径）——开园正常，DevTools Network 无 404、无对根路径 / 的请求
    #   b) Application → Service Workers 激活后，Cache Storage 应有 suzhou-garden-v50-<buildHash> 与 suzhou-garden-assets-v23
    #   c) DevTools 勾 Offline，刷新 ——仍能开园（模型来自资产桶）
    #   d) 改任意 src 文件 → 再 npm run build:prod（buildHash 变）→ 在线刷新：新桶装好后旧 v50-<旧哈希> 桶被删、资产桶保留、页面不需刷两次
    #   e) 也可在根路径 http://localhost:8090/garden/ 之外另起 python3 -m http.server -d dist 验根路径部署

## 五、人眼验收

1. 音景：声像跟视角转（左右耳）；脚步声、雷声的左右方位是否对。
2. 明信片：三种明信片都能导出（下载文件能打开、画面正确）。
3. 上下文丢失恢复（DevTools 或 `WEBGL_lose_context` 触发 lose → restore）：水面反射/折射、阴影、环境反射是否都回来；恢复瞬间是否闪一帧黑/白；再用 `?ctxrestore=0` 对照旧行为。
4. dist 版：启动正常；断网后再启动正常（见第四节第 5 步）。

## 六、未做 / 留待

- 其余约 118 个"普通静态"探针仍自建服务器，待按 `probe/_static-inventory.mjs` 分批迁到公共 harness。
- 移动真机矩阵未跑。
- S 弯茎、龟/鸭降频：待人眼判断后再定，本批未动。
- context-restore-guard 阈值未校准（从未跑过）。
- build:prod 只做了 node 层校验（清单哈希、源码不动、模块数、相对 import 可解析、sw.js 只换 CACHE 名、构建可复现）；**dist 在真浏览器里的启动 / 离线 / 换桶未验**。

## 七、产物字节量测（`npm run build:prod`，node 内实测，gzip 为 zlib level 9）

| 范围 | 原始 | esbuild 压缩后 | 降幅 |
|---|---|---|---|
| src 68 个模块（字节） | 2,808,666 B（2742.8 KiB） | 831,870 B（812.4 KiB） | −70.4% |
| src 68 个模块（gzip） | 1,200,717 B（1172.6 KiB） | 345,469 B（337.4 KiB） | −71.2% |
| vendor.js（原样拷贝，不再压缩） | 1,034,794 B | — | gzip 286,123 B |

dist 共 98 个产物 + manifest.json：68 个压缩模块、29 个原样拷贝文件（15,197,850 B，含 GLB / mp3 / draco / vendor.js / index.html 等）、1 个 sw.js。构建哈希（本提交树）`fed79394b0`。
