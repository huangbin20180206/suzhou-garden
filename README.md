# 苏州园林 · 拙政园远香堂对景

> 用 Three.js 在浏览器里演绎江南园林：**程序化建模 + 三轴可交互环境系统 + 零 CDN 离线交付**。
> 场景取意于拙政园，并非实景测绘复原；建筑、人物和天象的取舍见[场景说明](docs/SCENE-GUIDE.md)。
> 通过本地 HTTP 服务打开 `index.html`，可观赏水榭、游廊、石桥、太湖石假山、荷池竹柳，以及晨昏四季阴晴雨雪。

```
时段 晨 午 暮 夜 × 季节 春 夏 秋 冬 × 天气 风和日丽 / 狂风暴雨 / 雨后初晴 / 银装素裹 / 薄雾烟霭 / 细雨 / 雪霁
外加一根 0~24h 连续时辰滑杆 —— 切换环境一般按 2.8 秒平滑过渡，不是硬切贴图。
```

---

![苏州园林 · 拙政园远香堂对景](docs/cover.jpg)

*正午 · 夏 · 风和日丽。截图取自无头软渲染回归（SwiftShader），实机画面更亮更锐。*

### 效果图

| 私塾晨课（点景人物） | 荷池生态（莲蓬 · 浮叶 · 汀步） | 夜 · 薄雾（灯笼与星空） |
|---|---|---|
| ![私塾晨课](docs/school.jpg) | ![荷池生态](docs/pond.jpg) | ![夜景](docs/night.jpg) |

---

## 目录

- [快速开始](#快速开始)
- [操作方式](#操作方式)
- [功能速览](#功能速览)
- [项目结构](#项目结构)
- [验证体系](#验证体系)
- [文档索引](#文档索引)
- [许可](#许可)

---

## 快速开始

```bash
npm install          # 只为本地开发（three + esbuild）；页面本身不依赖 node_modules

npm run serve        # 静态服务器 → http://127.0.0.1:8935
npm run check        # 语法门禁（src/*.js 逐个 node --check，1 秒）
npm run audit        # 拆分守卫：漏 import / 给 import 绑定赋值 / 引用内联专有名（3 秒）
npm run unit         # 纯函数、运行边界、服务器与人物回放单元回归
npm run unit:coverage # 画质/分享/路径/环境缓存模块覆盖率（零新增依赖）
npm run test:edges   # 启动故障、生产移动端、分享接管与运行中缩放
npm test             # 无头回归 57 项（Playwright 加载真实页面做断言）
npm run verify       # **一条命令串行跑全部 148 道门**（≈90m，交付前必跑；2026-10-13 实测 91 分钟）

npm run build:vendor # 重新打包 vendor.js（three + addons → 本地 ESM）
npm run build:prod   # 生产模块构建 → dist/（src 逐模块 esbuild 压缩、保留 ESM 模块图；dist/manifest.json 记 sha256；dist/sw.js 的 CACHE 加构建哈希后缀；只用相对路径，可子路径部署）
node probe/perf-ab.mjs # 固定条件性能 A/B（本机独占；基线 vs warm=par/precompile=1/instancing=0/animlod=0/postfx=full，JSON 进 outputs/perf-ab/）
```

PWA 安装会预缓存完整代码模块，更新成功后立即断网仍可启动；模型资产桶继续跨应用版本复用。新增或删除源模块后，运行[模块清单生成器](tools/gen-module-manifest.mjs)，单元与验证链会检查清单是否遗漏。安装清单成员变化时同步升应用缓存版本；普通代码内容变更仍走网络优先。

```bash
node tools/gen-module-manifest.mjs --write
node tools/gen-module-manifest.mjs --check
```

> ⚠️ **不要用 `file://` 直接打开** `index.html` —— ES module 与 `.glb` 会被 CORS 拦下。
> 必须经由 http 服务（`npm run serve`、`python -m http.server` 或任意静态托管）。
> 若启动失败，页面会给出可读的失败态与「重试」按钮，而不是永远停在「营造中…」。

**部署**：整个站点 = `index.html` + `src/*.js` + `vendor.js` + `assets/*.glb`（外加 PWA 三件套
`manifest.webmanifest` / `sw.js` / `icons/`），纯静态，丢进任意静态托管即可。
**离线/内网可用**：three.js 与全部 addons 已由 esbuild 打进本地 `vendor.js`，页面**不请求任何外部 CDN**
（大陆网络下 unpkg / jsDelivr 常不稳定，这是硬约束）。资产分发另有**可选** CDN 轨道（默认关闭，见下段）。

**可选 CDN 基址（双轨 · 默认关闭）**：`assets/*.glb` 与 `assets/thunder.mp3` 默认全部走本地相对路径；需要分流到 CDN 时**不用改代码**，在 URL 参数 `index.html?cdn=<encodeURIComponent(基址)>`（只影响本次加载，优先级更高）或 `localStorage.setItem('suzhou-cdn-base', 'https://cdn.example.com/sg/')` 后刷新（该浏览器持续生效，例 `?cdn=https%3A%2F%2Fcdn.example.com%2Fsg%2F`）中二选一。基址只认绝对 `https://`（本机调试另认 `http://localhost` / `127.0.0.1` / `[::1]`），不得带凭据、query、hash，不合法时告警一行并走本地；CDN 失败或超过预载预算 60%（180s 中的 108s）自动回退本地一次，本地也失败才走降级链。白名单、`?cdnraw=1`、`CDN_STATE` 诊断与 SW 缓存边界见 [docs/FEATURES.md](docs/FEATURES.md) 的「可选 CDN 基址」。

---

## 操作方式

| 输入 | 作用 |
|---|---|
| 鼠标拖动 / 滚轮 | 旋转视角 / 缩放（OrbitControls，触屏双指同样可用） |
| `1` `2` `3` `4` | 时段：晨 / 午 / 暮 / 夜（锚点随季节代表日与日轨变化） |
| `Q` `W` `E` `R` | 季节：春 / 夏 / 秋 / 冬 |
| `A` `S` `J` `F` `G` `H` `K` | 天气：风和日丽 / 狂风暴雨 / 雨后初晴 / 银装素裹 / 薄雾烟霭 / 细雨 / 雪霁 |
| 时辰滑杆 | 0~24h 连续时间，拖动 0.45s 跟手；日落、月夜、黎明渐亮都是连续量 |
| `P` 或「明信片」 | 现场渲一帧 + 合成题跋（「远香堂 / 拙政园·时辰季节天气 / 日期」）→ 下载 PNG |
| `M` 或「音景」 | 开关程序化音景（风 / 雨 / 虫鸣 / 鸟鸣，零音频资产） |
| `Z` 或「导览」四个按钮 | 机位巡览：立峰·云根 / 远香堂 / 荷风四面 / 全园（1.4s 平滑飞行，从当前画面出发） |
| `T` 或「巡游」 | 带字幕自动巡游：立峰 → 题名石 → 远香堂 → 荷风四面 → 全园，每站停留 6s、**边飞边出字幕**；任意交互即接管 |
| `X` 或「偶得」 | 随机一幅景色：时段按出片率加权、季节均匀、天气先按季节过滤合法集再按时段调权；三连全同则重抽 |
| 点击水面 | 投石问路：在点处起一圈涟漪（按下→松开位移 >6px 视为转视角，不起圈） |
| 「长曝」 | 长曝光明信片：28 帧加性堆积 —— 星点走成圆弧、萤火拖出断点虚线、雨丝拉成银线 → 下载 PNG |
| `0` 或 `Home` | 视角复位 |

快捷键在输入框内、输入法组合中、长按重复、以及 `Ctrl/Cmd/Alt` 组合下自动让行（不抢浏览器快捷键）。

---

## 功能速览

- **建筑与园林**：程序化歇山屋顶（起翘翼角、斗拱、筒瓦）、四种窗格、水榭、游廊、石拱桥、汀步、太湖石假山与四层远山（全部程序化几何 + Canvas 贴图）。
- **水与生态**：实时平面反射 + 真折射池底贴图、涟漪池（InstancedMesh 20 环）、锦鲤（按鱼背穿越水面触发涟漪）、泳龟、蜻蜓、水禽。
- **植被物候**：竹、垂柳、紫藤、芭蕉、荷花/睡莲/莲蓬、桃（叶/花/果/落花）；保留明度的季节换色 + 每片叶独立相位的顶点风场。
- **人物**：无脸、四分区分色的点景人物与绑定骨骼 GLB 并存（GLB 失败保留程序化替身）；有日程（私塾晨课 / 水榭 / 夜步）与步态。
- **环境与氛围**：三轴环境系统（4 时段 × 4 季节 × 7 种可见天气，84 种合法组合，另有 0~24h 连续时辰）、GPU 雨雪、积雪/湿润注入、Bloom/GTAO/自研调色、丁达尔体积光、夏夜萤火、星空与长曝。
- **交互与交付**：开场运镜、加载页真实进度、留影明信片、程序化音景、导览与带字幕巡游、偶得随机景色、分享链接、WebGL 上下文恢复、PWA 离线。

完整功能清单、三轴环境系统的组合规则与设计理由：[docs/FEATURES.md](docs/FEATURES.md)。

---

## 项目结构

```text
suzhou-garden/
├─ index.html            壳：CSS + DOM + 一行模块入口 `<script type="module" src="./src/main.js">`（场景代码全在 src/）
├─ src/main.js           页面唯一模块入口（2026-10-31 由 index.html 内联主模块逐行迁出）：import 装配 + 抽屉接线 + 启动兜底/看门狗
├─ src/                  场景代码 109 个模块，按原节号命名（00-config … 13-preload + 14-props + 2b-wind + app）
│                        ⚠️ 模块顶层代码在 import 时就会跑；14-props 顶层建材质/贴图时不得消耗全局随机流
├─ vendor.js             esbuild 打包的 three r184 + addons 本地 ESM（零 CDN，含 Draco/KTX2/Meshopt 解码器）
├─ sw.js                 Service Worker：代码类 network-first（改了即所见）+ 资产 cache-first（PWA 离线）
├─ manifest.webmanifest  PWA 清单；build-entry.js 是 vendor 打包入口（新增 addon 在这里补一行）
├─ assets/               约 2.7 MB · 5 个 GLB（锦鲤 / 龟 / 荷 / 芭蕉 / 金刚鹦鹉，贴图已重编码压缩）+ thunder.mp3；其余全部程序化生成
├─ probe/                探针 228 个 .mjs：门禁 / 审计 / 样张 / 诊断（串行跑；verify-all.mjs 一条命令串行跑全部 148 道门）
├─ tools/                构建与生成脚本：release / build-prod / gen-module-manifest / gen-asset-manifest / code-map / task-worktree
├─ docs/                 现行卷（active）+ archive/（历史只读）+ gate-evidence/（证据）+ 4 张配图
└─ outputs/              本地产物（未入库）：审计 / 分析 / 截图；一次性脚本在 outputs/_diag/
```

**完整目录树、`probe/` 各门职责与 `src/` 代码地图**：[docs/STRUCTURE.md](docs/STRUCTURE.md)。
**加模块前必读**：[docs/ENGINEERING-NOTES.md](docs/ENGINEERING-NOTES.md) 附录「拆模块的两条破环通则」；`14-props` 消耗全局随机流会让全园布局漂移且不报错。

---

## 验证体系

一条命令 `npm run verify` 串行跑全部 148 道门；门数真值源是 `probe/verify-all.mjs` 的 `SUITES` 与 `QUICK`，分类真值源是 `probe/_gate-tags.mjs`。日常三连：`npm run check` → `npm test`（无头回归 **57 项**）→ `npm run verify -- --changed`；`npm run verify:quick` 是快兜底，共 53 道快门（≈5 分钟；清单一律以 `QUICK` 集合为准）。单门复核：`node probe/verify-all.mjs --gates=mist-guard,hill-guard`（对 path 与 label 做子串匹配，**匹配不到就响亮报错**，不许把「没匹配到」当成全绿）。完整门禁与专项表、`npm test` 覆盖项见 [docs/VERIFICATION.md](docs/VERIFICATION.md)。

### 门禁分层（运行边界，2026-12-02）

门的分类只有一处真值：`probe/_gate-tags.mjs`（`gate-tags-unit` 保证每道门都有标签）。

| 层 | 门数 | 在哪跑 | 判据性质 | 结论效力 |
|---|---|---|---|---|
| 纯 node | 52 | 推送即跑（CI `node-gates`，约 3~5 分钟，唯一阻塞合并的托管）；本机 `npm run verify:quick` 覆盖其大部分 | 语法 / 纯函数 / 清单 / 台账 / 文档契约 | 红即真红（含 2026-12-17 起的 `docs-sentinel`：AGENTS 契约 / 状态头 / 门数数字 / 引用完整性） |
| 浏览器 logic | 58 | **2026-12-17 起不再挂 push/PR**：只在 CI 夜间定时（18:30 UTC）或手动勾选 `browsers` 时跑（6 分片，Linux SwiftShader 软渲染），无 `continue-on-error`；已知只在软渲染上红的门列在 `probe/_quarantine.mjs`（带 owner / 到期日 / run 证据），verify-all 单列为 ⏸ 隔离、不计失败也不算通过，到期自动失效；本机 `node probe/verify-all.mjs --tag=logic --kind=browser` | 状态 / 几何 / 计数 / 自身前后对比 | 断言红按回归处理；`Timeout … exceeded` 先查等待上限；隔离清单与处置见 `docs/STATUS.md` |
| 浏览器 pixel | 38 | 只手动（CI 勾选 pixel 或 PR 打 `browser-gates` 标签） | 绝对像素 / 亮度阈值 / 本机录制基线 / GPU 绝对耗时 / 墙钟实时窗口 | 软渲染结果仅参考，正式验收以本机真 GPU 独占 `npm run verify` 为准 |

软渲染开园 160~380s，CI 设 `HARK_TIMEOUT_SCALE=6`：**只放大"最多等多久"**（`scaleMs()`），判据数值不动。
logic 浏览器门里 ≥25s 的 `timeout` / `setDefaultTimeout` / `Date.now()` 截止必须写成 `scaleMs(N)`，
裸数字由 `gate-tags-unit` ⑥ 直接判红；短于 25s 的 timeout 多是"多久内必须响应"的判据本身，不许放大。

> 无头软渲染（SwiftShader）下截图偏暗、fps 显示极低，**只用于结构与像素级回归，不代表实机帧率**。
> 天气/时段切换需等 `ENV.t >= 1` 再截图，否则会截到过渡中间态。

---

## 文档索引

- **先看 [docs/STATUS.md](docs/STATUS.md)**：当前版本、实测基线、CI 现状、已知红/隔离清单与到期日、下一步 —— 唯一活的一页。
- **[AGENTS.md](AGENTS.md)**：唯一常驻工程契约（开工前五件套 / 读取 / 改动 / 验证 / 记录 / 并行，≤200 行）；`CLAUDE.md` 只是指向它的薄壳；变更记录见 [CHANGELOG.md](CHANGELOG.md)。
- **项目分卷（`docs/` 顶层，现行 active）**：
  - [docs/FEATURES.md](docs/FEATURES.md) —— 实现了什么（建筑 / 水 / 植被 / 人物 / 环境后期 / 工程侧）、三轴环境系统、可选 CDN 基址全文。
  - [docs/RENDERING.md](docs/RENDERING.md) —— 渲染管线、逐项性能取舍、实测对照、启动分段与暖编译 A/B（含残留观察）。
  - [docs/STRUCTURE.md](docs/STRUCTURE.md) —— 完整项目结构树、`probe/` 探针一览、`src/` 代码地图。
  - [docs/VERIFICATION.md](docs/VERIFICATION.md) —— 门禁/专项一览、`npm test` 覆盖、软渲染与截图注意事项。
  - [docs/ENGINEERING-NOTES.md](docs/ENGINEERING-NOTES.md) —— 20 条关键工程决策与踩坑记录（现象 → 根因 → 修法 → 实测数据）+ 破环通则。
- **其它现行文档（`docs/` 顶层，首行 `<!-- status: active · … -->`）**：[SCENE-GUIDE.md](docs/SCENE-GUIDE.md)（写意边界与取舍）、[PARALLEL-WORKFLOW.md](docs/PARALLEL-WORKFLOW.md)、[RELEASE.md](docs/RELEASE.md)、[art-license.md](docs/art-license.md)、[SHARE-2026-12-24.md](docs/SHARE-2026-12-24.md)；债务看板见 [docs/DEBT.md](docs/DEBT.md)（超限模块/函数台账 + `module-size-guard` 门禁用法 + 拆分批次的行为等价证据）。
- **历史归档（`docs/archive/`，`archived`/`superseded`，只读）**：`HANDOFF-*.md`、过期评审/审计/计划/清单，以及 [docs/archive/ROADMAP-2026.md](docs/archive/ROADMAP-2026.md)（README 原「开发计划：继续优化与完善」全文：历史完成项与当时数字口径、验证历史快照、本地 `outputs/` 文档表）；[2026-11-27 代码体检与执行记录](docs/archive/REVIEW-2026-11-27.md)、[06-vegetation 二次拆分方案](docs/archive/refactor-plan-12env-06veg-2026-10-12.md) 等也在那里。历史分卷里的数字是当时的快照，不代表现在；CHANGELOG 的历史分卷见 [CHANGELOG.md](CHANGELOG.md)。
- **规则与数字核对**：`node probe/gate-count-sync.mjs` 钉住 README 的门数（148 / 53 / 228 / 109 / 三层 52·58·38）；`node probe/docs-sentinel.mjs`（纯 node，<1s）检查状态头、归档位置、现行文档里的门数口径与 `docs/` 链接，开工前可加 `--branch` 做分支落后自检。

---

## 许可

代码以 `package.json` 中声明的 ISC 发布；内嵌依赖 three.js 为 MIT。
`assets/` 下的 5 个 GLB（锦鲤 / 龟 / 荷 / 芭蕉 / 金刚鹦鹉）为 AI 生成资产，供本项目使用。
⚠️ AI 生成的 GLB 常带 `metallicFactor=1` —— 低档位没有强环境反射时会渲染成**黑块**
（金刚鹦鹉实测：假山顶上只看到一个小黑点）。挂载时必须把 `metalness/roughness` 压回合理区间，
见 `src/08-assemble.js` 的 Macaw 段注释。
