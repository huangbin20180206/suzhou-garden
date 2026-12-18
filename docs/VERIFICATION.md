<!-- status: active · last-verified: 2026-12-17 · owner: Hark -->

# 验证体系详解

> 本卷由 2026-12-17 从 README.md「验证体系」切出，是持续维护的现行卷：完整门禁/专项表、分层运行边界、`npm test` 覆盖与运行提醒。总览与分层表同时留在 [README](../README.md#验证体系)。
> 真值只有一处：`probe/verify-all.mjs` 的 `SUITES` / `QUICK`、`probe/_gate-tags.mjs`；文中 148 / 53 / 57 等由 `gate-count-sync` 与 `docs-sentinel` 核对。2026-09-22 与 2026-10-03 的历史验证快照（当时口径，已过期）归档在 [ROADMAP-2026.md](archive/ROADMAP-2026.md) 附录 A。

## 门禁与专项一览

| 门禁 | 命令 | 说明 |
|---|---|---|
| 语法 | `npm run check` | `src/*.js`（**102 个模块**，含入口 main.js）+ `build-entry.js` + `sw.js` 逐个 `node --check`，1 秒出结果 |
| 拆分 | `npm run audit` | `import-audit.mjs` 四条判据（漏 import / 给 import 绑定赋值 / 引用内联专有名），3 秒 |
| 拆分 | `node probe/codeonly-unit.mjs` | `_codeonly.mjs` 的"什么算引用"契约单元测试，0.2 秒 |
| 单元 | `npm run unit` | 全部正式单元（含缓存恢复、输入生命周期、离线模块安装、清单完整性），保留人物 loader 分组，退出码即结论 |
| 覆盖率 | `npm run unit:coverage` | 画质判定、分享编解码、共享路径解析器与环境缓存的 V8 覆盖率，含故障注入单测 |
| 运行边界 | `npm run test:edges` | 非 localhost 且 webdriver=false 的生产交互、启动故障与同页 resize |
| 回归 | `npm test` | Playwright 无头加载真实页面，**57 项断言**，退出码即结论 |
| 全量 | `npm run verify` | **一条命令串行跑全部 148 道门**（check → codeonly-unit → **preload-manifest-sync** → import-audit → wind-trajectory → shadow-cover → smoke → pageerror-guard → reel-guard → lamp-guard → mist-guard → … → **pwa-cache** → … → legibility-guard），任何一个红整体非零退出。**门数口径**：`verify-all.mjs` 的 `SUITES.length`；`verify:quick` = 52。⚠️ 完整清单以 `verify-all.mjs` 的 `SUITES` 表为准（上面这张表不是全量） |
| 分层 | `npm run verify:quick` | 53 道快门（≈5 分钟）：check / codeonly-unit / preload-manifest-sync / import-audit / changed-map-unit / **env-phenology-unit** / **env-solar-unit** / **env-solarterm-unit** / **env-blend-unit** / **env-nature-unit** / **fixed-step-unit** / **actor-replay-unit** / **visit-edge-unit** / **ux-pure-unit** / **static-server-unit** / **runtime-edge-unit** / **env-cache-unit** / **walk-input-unit** / **sw-module-unit** / **unit-inventory-unit** / **batch-plan-unit** / **art-license-unit** / **sound-module-unit** / **postcard-module-unit** / **static-migrate-unit** / **perf-ab-unit** / **build-prod-unit** / **ctx-restore-unit** / **audit-fix-unit** / **health-unit** / **gate-tags-unit** / **release-unit** / **selftest-unit** / **perf-budget-unit** / **corridor-support-unit** / **env-state-unit** / **gate-coverage-unit** / **geese-transition-unit** / **theme-tokens-unit** / **breakpoint-sync** / **garden-surface-guard** / **physics-consistency** / **mat-key-guard** / smoke / pageerror / **figure-foot-guard** / layout-fingerprint / random / **pmrem-env** / **fixed-timestep** / **water-fresnel** —— 日常改动后的兜底（个数与清单一律以 `verify-all.mjs` 的 `QUICK` 集合为准） |
| 分层 | `node probe/verify-all.mjs --gates=mist-guard,hill-guard` | 只跑指定门（对 path 与 label 做子串匹配；**匹配不到就响亮报错**，不许把「没匹配到」当成全绿） |
| 视觉 | 截图比对 | 新截图命名带版本号（`-v2`），与 `outputs/shots-*` 基线对比 |
| 专项 | `node probe/willow-audit.mjs` | 柳冠俯视覆盖率（扇区 × 环带射线求交，不依赖软渲染像素） |
| 专项 | `node probe/hero-shot.mjs [--isolate]` | 立峰样稿（隔离 / 近景 / 三态），并输出**漏透率**：材质临时改 DoubleSide，撒 90×90 平行射线，统计"穿过轮廓且穿墙"的格数占比 |
| 专项 | `node probe/pwa-cache.mjs` | PWA：外域缓存隔离（保留）+ 8 项资源断网 200 + 断网启动 + 四类 GLB 挂载 + 零 pageerror |
| 专项 | `node probe/pwa-cold-restart.mjs` | PWA 冷启动：持久化 profile 在线预热 → 关闭浏览器 → 断网重载，验证"关掉再开"仍可用 |
| 专项 | `node probe/wind-audit.mjs` | **风场审计（25 项）**：材质清单（进没进风场 / base·crown·tip 模式 / 振幅 / 位移上限）+ **L1/L2 调度器**（先在暴雨下回读 `windMul` 确认前提，再手动步进 900 秒仿真：风向 16 档栅格误差 <1e-6、档位号→`uWindVec` 映射、换向跨整数档且保持 ≥12s；风力只在天气区间内换档、保持 ≥5s、晴/暴雨区间分级、晴天增益 ≪ 暴雨增益）+ 灯笼单摆支点实测（绳上端位移恒为 0、位移随离支点距离递增）+ 荷花杆高与 GLB 花位下限对齐（丛顶取**最高株**，异步挂载下抓"第一株"会随机换株） |
| 专项 | `node probe/wind-trajectory.mjs` | **风场轨迹门禁（6 项，纯数学、<1s）**：把位移合成公式镜像到 JS，在**风向坐标系**里量"走向比（横/沿）、净转圈/s、方向一致率"。守"轨迹是细长条还是椭圆" —— 椭圆就是用户看到的"规律性旋转"（实测旧公式 0.52／抖振通道 0.75 → 改造后 0.22／0.26）。这类错误不报错、不崩、不影响任何别的断言，只有形状指标能抓 |
| 专项 | `node probe/wisteria-color.mjs` | **紫藤配色门禁（5 项）**：读花穗实例的 `instanceColor`，验"上浅下深"—— y–明度相关系数 + 同穗连续段前 1/4 比后 1/4 亮（结构判据）+ 两端色值落在参考图量级。渐变写反不报错、不崩，只能靠这条拦 |
| 专项 | `node probe/palette-ref.mjs <image>` | 参考图调色板：headless canvas 解码，按 HSV 色相分出"花（紫）/叶（绿）"，沿花穗竖直三等分报均值/受光 25%/背光 25% —— 配色校准拿数，不靠肉眼 |
| 专项 | `node probe/glb-profile.mjs [file]` | GLB 顶点高度剖面：分桶统计顶点数与水平半径，辨别"花瓣簇（半径小、密集）"与"叶盘（半径大）" —— 定位花位靠它，不靠猜 |
| 专项 | `node probe/koi-orbit.mjs` | **锦鲤轨道越界门禁（9 项）**：按池多边形逐点判内外 + 量点到岸线的最短距离，扫全周期 × 全抖动区间（含凹岸）；并自检"旧写法必须被判出池"，保证判据有牙 |
| 专项 | `node probe/duck-guard.mjs [--selfcheck]` | **池中水禽门禁（14 项）**：守的是**测量口径** —— 第一版用 `Box3.setFromObject` 量鸭子尺寸，那是**世界轴对齐盒**，鸭每帧绕 Y 转、盒子按"转到最外"撑开 ⇒ **屏幕上最窄的那一帧（正对机位）被量成 ~28px、实际 11px**：门禁绿着而鸭子是个点。现改**逐顶点投影 + 逐相位取最小值**（同帧虚胖实测 1.31~1.52×）。另守：整圈 24 相位全在池内 / 贴水面线 ±0.02m / 20s 内真在游 / **不占涟漪配额**（只挂常驻尾涡圈，spawn 计数落在 koi+turtle 水位内；若加了第三条涟漪链会 ~240 次/分当场爆）/ 本体在折射层而尾涡圈不在（吃水约体高一半＝半浸物；**这条第一版写反了，正是 refract-coverage 的反扫把它抓出来的**）/ 不投影·不并进静态网。🔧 `--selfcheck` 把倍率缩回 1.8 ⇒ 尺寸判据必须报红（实测 9.9px < 12） |
| 专项 | `node probe/perch-dragonfly.mjs` | **停栖蜻蜓门禁（14 项）**：锚点世界坐标是否乘过 instanceMatrix（不塌成一点）、贴锚点精度、手动步进 10 秒不漂走、连做 3 次转场且换了停点、冬季同口径隐藏 |
| 专项 | `node probe/stone-audit.mjs` | **立峰·题名石审计（16 项）**：欧拉示性数数真透孔（χ=2C−2g−b，要数**边界环**不是边界边，否则 g 为负）、连通分量、瘦/收分/悬挑、题名石长高比与朝向与墨迹 |
| 专项 | `node probe/stele-legibility.mjs` | **题名石可读性门禁（8 项）**：从 `stele`（云根近观）机位打射线**硬判**"首个命中=题名石且正面度 < −0.2"；另断言 `gotoViewpoint` 确实把机位自带的 `minDist` 交给 `flyTo`（OrbitControls 每帧夹半径，漏传就被静默弹回 9m —— 方位对、行程走完、不报错） |
| 专项 | `node probe/longexposure-guard.mjs` | **长曝光明信片门禁（6 项）**：合成本身不炸 + 零 pageerror；合成期间临时抬起的 `uStarRot` 必须**归零**（忘复位＝日常星星天天转，不报错、不崩）；长曝 ≠ 单帧（星移 / 萤火拖尾 / 水面拉丝会让像素分布明显变化）。样张 `outputs/visual/lxp-*.png` |
| 专项 | `node probe/peach-guard.mjs` | **桃花四季与晴午波光门禁（12 项）**：桃是落叶观花乔木 → 生命周期必须由**季节显隐通道**驱动：春（叶/花/落花在、果隐）、夏（果现、花隐）、秋（叶在、花/落花隐）、冬（叶/花/果/落花**全隐**，裸枝过冬）；另验"晴午水面太阳波光"只在**接近正午 × 晴天**亮（夜 / 暴雨 = 0）。样张 `outputs/visual/peach-*.png` |
| 专项 | `node probe/intro-guard.mjs` | **开场运镜门禁（22 项）**：探针 / 减弱动效下不自动播、`?intro=1` 从 K0（云外俯瞰）起飞、飞行期间 `controls.enabled=false` 且 `minDistance` 放开到 0.2（否则焦点会被每帧夹回）、走完 K0→K2 后落点与 `overview` 机位吻合（实测 0.00m）、让位后**原地冻结**（键盘 `K` 位移 0.0000m）＋滚轮只让位不位移。⚠️ 判"冻结"别用滚轮：滚轮本身会触发 OrbitControls 变焦，相机合法移动 → 假红 |
| 专项 | `node probe/loading-guard.mjs` | **加载页门禁（18 项）**：结构 7 件齐全 / 封面图 200 / Ken Burns 是慢推（≥5s）/ 流光条 infinite / 首帧后 `.done` + `pointer-events:none` + 已淡出，以及**进度必须真的在动**（≥3 个中间宽度、单调不减、终值 100%、更新次数 ≤14 与 10 个暖编译桶吻合）与阶段名只取自 `WARM_STAGES`、收尾文案换成「即 将 开 园」。⚠️ 编译期主线程是冻的，`page.evaluate` 轮询抓不到中间态 —— 必须 `addInitScript` 预挂 `MutationObserver` |
| 专项 | `node probe/warmboot-guard.mjs` | **分帧暖编译门禁（9 项，自带负例）**：出现「暖机」刻度且在几何合并之后、本身真在干活（≥3s）、**首帧段 ≤1200ms**（polish15 由 800 上调）（暖 740ms / 老路径 28768ms，Iris Xe 实测）；负例＝传输层把 `warmBoot()` 换成 `Promise.resolve()` 再跑一遍，要求首帧段 **>3000ms** 且「暖机」刻度消失 —— 探针自己证明判据能红；另钉总时长代价（≤+35%，实测 +261ms）与 program 膨胀（≤+6，实测 +3）。⚠️ 两个配置**各开一个全新 browser**：着色器缓存跨页面复用，同一 browser 里跑两遍会变成"谁排后面谁快"（首版实测差 5.6 倍） |
| 专项 | `node probe/random-guard.mjs` | **偶得随机场景门禁（14 项，600 抽）**：三轴组合全合法（`weatherMutexReason` 为空，**核心**）、非冬不出雪、时辰落在锚点 ±0.6h、相邻不重复、标签三段式且与三轴一致（防"抽 A 报 B"）、四季四时段都抽得到、时段加权方向对（暮/夜 > 正午）、夜里晴+雾占比高于白天。⚠️ 代码里 `nightish` **只认 `time==='night'`**，把 dusk 并进"夜"会假红（首版 68% vs 69%）；⚠️ 比例类判据 120 抽只有 ~2σ，600 抽才 ~6σ |
| 专项 | `node probe/lampvol-guard.mjs` | **丁达尔体积光门禁（28 项，需 `?tier=high`）**：5 盏各 1 光团 + 1 光斑、几何必须是 **SphereGeometry**（退回 ConeGeometry 即红）且基半径 1（否则 `volR` 不再等于世界半径）、光团与灯内点光源**同父级且同高**（防改挂到挂点 pivot）、光斑平躺圆形、uLamp 随时段 / uRain 随天气 / 色温暖橙、**地面光斑那份材质也同步**；再加阳性对照（冻风 + 冻光团自身湍流时钟后只把 uLamp 归零 → 灯周变暗 **6.2σ**、差分热点落在光团格、局部信号 15× 全幅＝不是全屏洗白）。⚠️ 三条踩过的坑：窗口要对准**光团球心**（`lanternGroups` 存的是挂点、比灯体高 45px）；必须冻风（不冻时局部噪声 5.1 luma > 信号 1.45，方向判据一次对一次错）；噪声估计要用**稳健 σ** 而非极差（极差随样本数单调增长＝自己加码，4 样本 ×3 等于要求 10σ） |
| 专项 | `node probe/figure-audit.mjs` | **人物服色 / 衣构件 / 步态 / 朝向 / 取景门禁（45 项）**：读**实际材质**验袍身没退回近黑剪影、与 `FIG_PALETTE` 接线一致、腰带与袍身有明度对比；**交领必须 2 条**（1 条＝少半边，读不出"交"）+ 下摆衣缘存在 + 与袍身明度对比；**手持道具不许被袍身吞掉**（射线只打人物自身子树）；同框角色（slot 重叠）服色必须拉开；机位落位距离不许被 `minDistance` 夹回 9m、**身上 9 点（3×3）采样被挡 ≤2 处**（候选环射线求解，环按人物朝向旋转以默认拍正脸）、**机位自身周围必须有净空**（10 向短射线，防"相机扎进草丛"，见决策 17）、**拍前重测目标仍在画面内**（NDC）；散步不许退回"站桩滑行"（均速 / 前倾 / 步相按位移推进 / 身体起伏 / **朝向跟行进方向**）。顺带出 3 张人物样张 |

## 门禁分层（运行边界，2026-12-02）

门的分类只有一处真值：`probe/_gate-tags.mjs`（`gate-tags-unit` 保证每道门都有标签）。

| 层 | 门数 | 在哪跑 | 判据性质 | 结论效力 |
|---|---|---|---|---|
| 纯 node | 51 | 推送即跑（CI `node-gates`，约 3~5 分钟，唯一阻塞合并的托管）；本机 `npm run verify:quick` 覆盖其大部分 | 语法 / 纯函数 / 清单 / 台账 / 文档契约 | 红即真红（含 2026-12-17 起的 `docs-sentinel`：AGENTS 契约 / 状态头 / 门数数字 / 引用完整性） |
| 浏览器 logic | 58 | **2026-12-17 起不再挂 push/PR**：只在 CI 夜间定时（18:30 UTC）或手动勾选 `browsers` 时跑（6 分片，Linux SwiftShader 软渲染），无 `continue-on-error`；已知只在软渲染上红的门列在 `probe/_quarantine.mjs`（带 owner / 到期日 / run 证据），verify-all 单列为 ⏸ 隔离、不计失败也不算通过，到期自动失效；本机 `node probe/verify-all.mjs --tag=logic --kind=browser` | 状态 / 几何 / 计数 / 自身前后对比 | 断言红按回归处理；`Timeout … exceeded` 先查等待上限；隔离清单与处置见 `docs/STATUS.md` |
| 浏览器 pixel | 38 | 只手动（CI 勾选 pixel 或 PR 打 `browser-gates` 标签） | 绝对像素 / 亮度阈值 / 本机录制基线 / GPU 绝对耗时 / 墙钟实时窗口 | 软渲染结果仅参考，正式验收以本机真 GPU 独占 `npm run verify` 为准 |

软渲染开园 160~380s，CI 设 `HARK_TIMEOUT_SCALE=6`：**只放大"最多等多久"**（`scaleMs()`），判据数值不动。
logic 浏览器门里 ≥25s 的 `timeout` / `setDefaultTimeout` / `Date.now()` 截止必须写成 `scaleMs(N)`，
裸数字由 `gate-tags-unit` ⑥ 直接判红；短于 25s 的 timeout 多是"多久内必须响应"的判据本身，不许放大。

## 无头回归（`npm test`）与运行提醒

`npm test` 覆盖：启动零 console error · 几何合并零校验告警 · 五类 GLB 到齐 · draw calls <800 ·
三角形 <420 万 · 锦鲤在游动 · 切夜过渡收敛与光强下调 · 暴雨雨量/底值风（审计 B03 回归）·
夏季雪被拒且按钮置灰 · 冬季雪合法生效 · 晨雾密度区间 · 时辰滑杆拖动与 `HH:MM` 读数 ·
时段按钮回锚点 · 明信片生成含题跋 PNG · 音景开关往返 · `0` 键复位 · stats 刷新 ·
视口缩放自适应 · 移动端 320px 无横向溢出 / `aria-pressed` 齐全 / 命中区 ≥38px ·
PWA 三件套可取且注册不报错 · 导览巡游启停与字幕联动 · QOS 三档像素比往返 · 后台暂停接线。

> 无头软渲染（SwiftShader）下截图偏暗、fps 显示极低，**只用于结构与像素级回归，不代表实机帧率**。
> 天气/时段切换需等 `ENV.t >= 1` 再截图，否则会截到过渡中间态。
