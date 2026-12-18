<!-- status: active · last-verified: 2026-12-18 · owner: Hark -->

# 项目结构与代码地图

> 本卷由 2026-12-17 从 README.md 切出，是持续维护的现行卷：完整目录树、目录内各文件职责、探针清单与 `src/` 代码地图。拆模块的两条破环通则见 [ENGINEERING-NOTES.md](ENGINEERING-NOTES.md) 附录。

```
suzhou-garden/
├─ index.html            壳：CSS + DOM + 一行模块入口 `<script type="module" src="./src/main.js">`（场景代码全在 src/，拆分经过见 [ROADMAP-2026.md](archive/ROADMAP-2026.md) 的「单文件拆模块」）
├─ src/main.js           页面唯一模块入口（2026-10-31 由 index.html 内联主模块逐行迁出）：`import` 装配（顺序 = 全站求值顺序）+ 抽屉接线 + 启动兜底/看门狗
├─ src/                  场景代码 109 个模块（2026-12-14 polish22 增 11f-yuanqian；2026-12-11 polish19 增 07b-farwater、15g-swing；行数为 2026-12-13 实数 48973；`src/00c-ux.js` 片尾 `DEMO_STATS` 的 `srcLines` 由 `gate-count-sync` 按实际行数核对），按原节号命名（00-config … 13-preload + 14-props + 2b-wind + app）
│                        ⚠️ 模块**顶层**代码在 import 时就会跑 —— 加东西前先读 ENGINEERING-NOTES.md 附录的「拆模块的两条破环通则」
│                        ⚠️ 14-props（园林陈设）模块**顶层**建材质/贴图时**不得消耗全局随机流**
│                        （`makeInkWashTex(私有 mulberry32)` 就是为此加的形参），否则其后
│                        所有抽样整体前移、全园布局漂且不报错（layout-fingerprint 会报"新增/消失"）
├─ vendor.js             esbuild 打包的 three r184 + addons 本地 ESM（零 CDN，含 Draco/KTX2/Meshopt 解码器）
├─ sw.js                 Service Worker：代码类 network-first（改了即所见）+ 资产 cache-first（PWA 离线；策略见 2026-09-23 修正）
├─ manifest.webmanifest  PWA 清单（独立窗口 / 主题色 / SVG 图标）
├─ build-entry.js        vendor 打包入口（新增 addon 时在这里补一行）
├─ assets/               约 2.7 MB · 5 个 GLB（贴图已重编码压缩）：锦鲤 / 龟 / 荷 / 芭蕉 / 金刚鹦鹉
│                        ＋ thunder.mp3（懒加载的点缀音效）。其余全部程序化生成
├─ probe/                探针 228 个 .mjs：门禁 / 审计 / 样张 / 诊断（串行跑，并行会争渲染资源）
│                        ⚙️ 一次性诊断脚本归档在 `probe/_attic/<日期>/`（不入库，搬回原路径即复原）
│  ├─ verify-all.mjs     **一条命令串行跑全部 148 道门**（`npm run verify`，≈90m，2026-10-13 实测 91 分钟；门数以它的 SUITES 表为准）
│  ├─ check.mjs          语法门禁：index.html 只许一行入口 src/main.js + src/*.js 逐个 node --check + no-undef
│  ├─ codeonly-unit.mjs  语法判定单元门禁：`_codeonly.mjs` 的"什么算引用"契约（判宽=假红、判窄=假绿，两个方向都静默）
│  ├─ import-audit.mjs   拆分守卫（4 条判据，见 [ROADMAP-2026.md](archive/ROADMAP-2026.md) 的「单文件拆模块」）：漏 import / 给 import 绑定赋值 /
│  │                     引用入口 src/main.js 专有名字 —— 后两类都是**运行期才炸或完全静默**的
│  ├─ _codeonly.mjs      ⚙️ 工具：check / import-audit / _extract-section 共用的"语法判定"单点（改它必跑 codeonly-unit）
│  ├─ _extract-section.mjs ⚙️ 工具（2026-10-31 起退役，已无内联模块）：按原节号把内联模块的一段抽成 src/NN-*.js
│  ├─ preload-manifest-sync.mjs **预载清单一致性（7 项判据 + 4 条负例自检）**：sw.js 的 GLBS
│  │                     与 13-preload 的 PRELOAD_MANIFEST 必须**同一批**（双向差集 + bytes
│  │                     对磁盘 + SHELL 完整性）。纯 node、<1s。守的是一条写在两个文件注释里、
│  │                     此前**无人把守**的红线：2026-10-02 加金刚鹦鹉时只改了 13 漏了 sw.js，
│  │                     而当时全套门禁全绿（check 遍历的就是清单本身 ⇒ 看不见"少了一件"），
│  │                     危害是**装成 PWA 后断网首开少一只鹦鹉**（required:false ⇒ 更静默）
│  ├─ pwa-cache.mjs      PWA 离线（缓存隔离 + 旧版本预热 + 真实 SW 更新 + 新版未经预热即断网 + 10 项资源 + 五类 GLB）
│  ├─ smoke.mjs          57 项无头回归（自带 http 服务 + Playwright）
│  ├─ wind-trajectory.mjs 风场轨迹门禁（6 项，纯数学）：轨迹是"细长条"还是"椭圆"（2026-09-18 的"植物打转"）
│  ├─ shadow-cover.mjs   阴影视体覆盖门禁（16 项，纯几何）：园子地面网格点有多少落在 ortho 盒外
│  │                     ⚠️ 判据**不能**用像素 —— 暴雨雨丝逐帧随机，任何像素差分都退化成噪点图
│  ├─ pageerror-guard.mjs 运行时异常守卫（17 项）：**每次交互之后**都查 pageerror +
│  │                     "同状态连续两帧字节全同 = render 没在跑"判活性 + 像素差判「状态变了画面跟着变没」
│  ├─ reel-guard.mjs     时光流转门禁（16 项）　├─ lamp-guard.mjs 灯笼照明门禁（11 项）
│  ├─ mist-guard.mjs     夜雾远山门禁（25 项）：雾里远山不许比天空亮（MeshBasicMaterial 不吃光）
│  ├─ postcard-guard.mjs 明信片款式门禁（7 项）：钤印/题款；⚠️ 朱砂红必须在**夏季正午**测（秋枫色域重叠）
│  ├─ sound-guard.mjs    音景分层门禁（22 项）：`Snd.plan(p)` 是纯函数 → 无音频设备也能断言"夏午有蝉、冬没虫"
│  ├─ guide-guard.mjs    首次引导门禁（18 项）：一半判据在验**它有没有挡别人的路**（全屏 z-index:8 覆盖物）
│  ├─ wind-audit.mjs     风场审计（16 项）：谁进了风场 / 什么模式 / 多大振幅 / 位移上限 + 灯笼单摆支点实测
│  ├─ wisteria-color.mjs 紫藤配色门禁（5 项）：花穗渐变**方向**（上浅下深）—— 渐变写反不会有任何报错
│  ├─ koi-orbit.mjs      锦鲤/泳龟轨道越界门禁（9 项）：按池多边形**逐点**判内外 + 量离岸余量（含凹岸与全抖动区间）
│  ├─ perch-dragonfly.mjs 停栖蜻蜓门禁（14 项）：锚点是否乘过 instanceMatrix / 定时换点 / 不逐帧漂移 / 冬季隐藏
│  ├─ stone-audit.mjs    立峰·题名石审计（16 项）：欧拉示性数数**透孔数**、连通分量、瘦/收分/悬挑、卧石长高比与朝向
│  ├─ stele-legibility.mjs 题名石可读性门禁（8 项）：从 `stele` 近观机位**硬判**首个命中与正面度 +
│  │                     `gotoViewpoint` 是否把机位自带的 minDist 传下去（否则近观被弹回 9m）
│  ├─ figure-audit.mjs   人物门禁（服色 + 步态 + 取景）：袍身不许退回近黑剪影、腰带要有明度对比、
│  │                     同框角色服色要拉开、近景机位不许被 minDistance 弹回 9m、**相机到取景目标不许被遮挡**
│  │                     （机位靠候选环射线**求解**，不是硬编码偏移）、散步不许退回"站桩滑行"
│  │                     （均速/前倾/步相/起伏四项）。顺带出 3 张人物样张
│  ├─ figure-foot-guard.mjs **人物落脚门禁（4 项，纯射线 ~17s，入 quick）**：每个人物脚底必须
│  │                     贴着他**脚下那个面**（向下打射线取第一个 y<3.0 的命中，跳过屋顶/檐口），
│  │                     且那个面**不能是水面**；散步的人**沿整条散步区间扫描**（起点对不代表全程对）。
│  │                     守的是此前**零覆盖**的一类：figure-audit 查服色/道具/取景但不查脚底，
│  │                     layout-fingerprint 不哈希人物（noMerge）⇒ 2026-10-04 实测抓到两例 ——
│  │                     品茗的人 y 写死 0、陷进水榭台基 0.62m（1.61m 的人只剩 1.0m 露在外面），
│  │                     夜步的人散步区间越过游廊端点、有 2.5m 走在池面上。自带负例自检
│  ├─ refract-guard.mjs  水面真折射门禁（11 项）：把折射贴图读出来，验「鱼真的被渲进了池底贴图」
│  │                     且「世界 XZ → 纹素的映射方向没反」。两件事都**只能靠读像素**——
│  │                     状态/几何/贴图尺寸全对，鱼也可能全数"落在"池底上（正交相机的
│  │                     left/right/top/bottom 是相机空间量，而相机架在池心正上方 → 相机空间
│  │                     y = 世界z − 3，把世界包围盒直接塞进去会让视锥只盖池南一半）
│  ├─ refract-coverage.mjs 折射层**覆盖度**门禁（5 项）：正向清单（点名对象必须在层里，删一行标记就红）
│  │                     + 反向扫描（凡"下探水面 >15cm 且压到池体"却不在层的逐个报出，只放行
│  │                     **写了理由**的白名单）+ 计数下限。refract-guard 验的是"我想到要看的东西"，
│  │                     本门验的是"还有谁该在里面"——P2-5 首版就漏了池中立峰水下 1.24m、石矶、
│  │                     两伴石、三张驳岸石实例网格、石根草叶，状态全对、只有遍历场景才发现
│  ├─ weather-coverage.mjs 天气名单**覆盖度**门禁（14 项）：谁该积雪 / 该打湿却没被登记。
│  │                     判据四层 —— G0 自检（把竹竿移出雪表，G1 必须报红：探针自己证明"我能红"）、
│  │                     G1~G4 名单与标记的**对象身份**比对（零启发式）、G5 阳性对照、
│  │                     G6 像素行为（同一天气下**只切** uSnowCover：整幅 Δ 证明手段有效 +
│  │                     石刻 ROI 内有像素被盖白 + 无差异时占比必须为 0 的自证）。
│  │                     抓到的两处：竹竿 `bambooA/B` 配了 0.85（全表最高）积雪加成却不在雪表里
│  │                     （那加成从来是死代码）、题名石刻只登记 `wet` 漏了 `snow`
│  │                     ⚠️ 判据**不能**要求"石头明显变白"：太湖石朝上的面只占 31.6%，雪按
│  │                     "朝上程度"混白，竖面本来就上不去雪 —— 那是物理事实，不是缺陷
│  ├─ intro-guard.mjs   开场运镜门禁（22 项）：探针下不自动播、`?intro=1` 从 K0 起飞、
│  │                     **飞行期间焦点被冻结**（controls.enabled=false + minDistance 放开到 0.2）、
│  │                     走完 seg 0→2 后落点与 overview 机位吻合（实测 0.00m）、
│  │                     让位后原地冻结（键盘 K 位移 0.0000m）＋滚轮只让位不位移。
│  │                     ⚠️ 判"冻结"别用滚轮：滚轮本身就会触发 OrbitControls 变焦
│  ├─ loading-guard.mjs 加载页门禁（18 项）：结构 7 件齐全、封面图 200、Ken Burns 是慢推（≥5s）、
│  │                     流光条无限循环、首帧后 `.done` + `pointer-events:none` + 已淡出，
│  │                     以及**进度必须真的在动**（≥3 个中间宽度、单调不减、终值 100%、≤14 次更新＝
│  │                     10 个暖编译桶）与阶段名只取自 `WARM_STAGES`、收尾换成「即 将 开 园」。
│  │                     ⚠️ 主线程在编译期是冻的，`page.evaluate` 轮询抓不到中间态 ——
│  │                     必须 `addInitScript` 预挂 `MutationObserver`；
│  │                     ⚠️ `animationDuration` 返回逗号列（"1.1s, 10s"），`parseFloat` 只读第一个
│  ├─ warmboot-guard.mjs 分帧暖编译门禁（9 项，**自带负例**）：出现「暖机」刻度且在几何合并之后、
│  │                     本身在真干活（≥3s）、首帧段 ≤800ms（暖 740ms / 老路径 28768ms，Iris Xe 实测）；
│  │                     负例＝传输层把 `warmBoot()` 换成 `Promise.resolve()` 再跑一遍，
│  │                     要求它**首帧段 >3000ms** 且「暖机」刻度消失 —— 探针自己证明判据能红；
│  │                     另钉总时长代价（≤+35%，实测 +261ms）与 program 数膨胀（≤+6，实测 +3）。
│  │                     ⚠️ 两个配置**各开一个全新 browser**：着色器缓存跨页面复用，
│  │                     同一 browser 里跑两遍会变成"谁排后面谁快"（首版实测差 5.6 倍）
│  ├─ random-guard.mjs  偶得随机场景门禁（14 项，600 抽）：三轴组合全合法（`weatherMutexReason` 为空，
│  │                     **核心**）、非冬不出雪、时辰落在锚点 ±0.6h、相邻不重复、标签三段式且与三轴
│  │                     一致（防"抽 A 报 B"）、四季四时段都抽得到、时段加权方向对（暮/夜 > 正午）、
│  │                     夜里晴+雾占比高于白天。⚠️ 代码里 `nightish` **只认 `time==='night'`**，
│  │                     把 dusk 并进"夜"会假红（首版 68% vs 69% 就是这么来的）；
│  │                     ⚠️ 比例类判据 120 抽只有 ~2σ、600 抽才 ~6σ
│  ├─ lampvol-guard.mjs 丁达尔体积光门禁（28 项，需 `?tier=high`）：5 盏各 1 光团 + 1 光斑、
│  │                     几何必须是 **SphereGeometry**（退回 ConeGeometry 即红）且基半径 1
│  │                     （否则 volR 不再等于世界半径）、光团与灯内点光源**同父级且同高**
│  │                     （防改挂到挂点 pivot）、光斑平躺圆形、uLamp 随时段 / uRain 随天气 /
│  │                     色温暖橙、**地面光斑那份材质也同步**；再加阳性对照（冻风 + 冻光团自身
│  │                     湍流时钟后，只把 uLamp 归零 → 灯周变暗 6.2σ、热点落在光团格、
│  │                     局部信号 15× 全幅＝不是全屏洗白）。⚠️ 三条踩过的坑：窗口要对准**光团球心**
│  │                     （`lanternGroups` 存的是挂点、比灯体高 45px）；必须冻风（不冻时局部噪声
│  │                     5.1 luma > 信号 1.45）；噪声估计要用稳健 σ 而非**极差**（极差随样本数
│  │                     单调增长＝自己加码，4 样本 ×3 等于要求 10σ）
│  ├─ willow-audit.mjs   柳冠俯视闭合度审计（8 扇区 × 3 环带射线覆盖率）
│  ├─ pwa-cache.mjs      PWA 专项：缓存隔离 + 断网启动 + 四模型挂载验证
│  ├─ pwa-cold-restart.mjs PWA 冷启动：持久化 profile 在线预热 → 关浏览器 → 断网重载
│  ├─ _coverage-audit.mjs / _snow-diag.mjs    **只读诊断**（不入链）：名单覆盖度的人肉清单 + 雪注入取证
│  ├─ _program-audit.mjs / _program-count.mjs **只读诊断**（不入链）：首帧 63 个 shader program 的
│  │                     归因（cacheKey 逐 token 拆分 / usedTimes 分活孤儿 / 折射开关对照）。
│  │                     结论见 PITFALLS §30；`compileAsync` 已实测为负优化，别再试
│  ├─ hero-shot.mjs      特置立峰样稿：晨/午/暮 + 近景 + 隔离样张，并量测"漏透率"
│  ├─ visual-check.mjs   视觉验收样稿：紫藤 / 荷花低视角 / 竹林 / 灯笼 / 柳树 / 芭蕉 · 静风 vs 狂风同机位
│  ├─ shots-round8.mjs   第八轮样张：锦鲤俯视 / 收腰特写 / 立峰·题名石 / 两只停栖蜻蜓近景
│  ├─ asset-shots.mjs    资产样张批次（`[outDir]` 可指定输出目录）
│  ├─ boot-diag.mjs      启动延迟链**到达时刻**诊断（`deferBoot` 大件没插队时会 165s 才到位）
│  ├─ _p02-tdz.mjs       ⚙️ 工具：把启动期 pageerror 的**完整栈**打出来（smoke 只打 message，
│  │                     而 "Cannot access 'X' before initialization" 这类消息**不带行号**，
│  │                     十几个模块里谁在顶层读了谁，靠猜必错 —— 拆模块时靠它定位了 5 处环）
│  ├─ stele-block.mjs    遮挡物 + 地表剖面诊断（竖扫报首个命中体/法线/命中点，沿法线竖直下探得地表高度）
│  ├─ stele-viewpoint.mjs 近观机位求解：300 候选 × 逐高度射线打分，选正面度最优
│  ├─ stele-station.mjs  机位**端到端**落位验证：真调 `gotoViewpoint` 后量实际相机距离（慢 ~3min，不入链）
│  ├─ stele-clean.mjs    净室可读性验证（关掉草地/棱面干扰，单独量刻字对比度）
│  ├─ scene-survey.mjs   浮空/残留物普查：遍历可见网格筛"整块悬空且小"的候选（几何核对视觉模型误报用）
│  ├─ pixel-probe.mjs    渲染后**像素**取样（字色对比度的量化判据，眼睛给不出 RGB 差值）
│  ├─ crop-zoom.mjs      局部裁切放大：`<in.png> <out.png> [x0 y0 w h zoom]`（本机无 PIL，放大样张靠它）
│  ├─ glb-profile.mjs    GLB 顶点高度剖面（直接解 GLB 容器读 POSITION）：定位花瓣/叶盘所在高度
│  ├─ palette-ref.mjs    参考图调色板取样：headless canvas 解码照片，按色相分出花/叶并沿穗分带统计
│  ├─ figure-palette.mjs 画风参考图的**服色**取样：按 HSV 色相分桶统计高饱和像素（=衣着），
│  │                     报各桶均值/受光/背光 + 背景明度 + "衣色 vs 背景暗部"的对比预算（0~1 归一化裁剪）
│  ├─ repack-glb.mjs     GLB 贴图离线重编码（`--apply` 先备份再覆盖 `assets/`）
│  └─ serve.mjs          零依赖静态服务器（默认 8935）
├─ outputs/              开发证据（**未入库**，见 .gitignore）：审计 / 分析 / 交接文档 + 迭代截图
│  └─ _attic/2026-09-18/ 一次性诊断探针归档（**未物理删除**，搬回同名路径即复原；清单见该目录 MANIFEST.md）
│     └─ 2026-09-20/      同上（拆模块时的一次性诊断：绑定赋值扫描 / 四类 GLB 挂载计数）
└─ docs/                 现行文档（顶层 11 篇，带 status: active 状态头）+ archive/（历史只读，含 ROADMAP-2026）+ gate-evidence/（证据）+ 4 张配图
                           → 现状看 docs/STATUS.md；规则看根目录 AGENTS.md（CLAUDE.md 只是指向它的薄壳）
```

## 代码地图

`src/` 按**原节号**命名的 109 个模块（每个文件顶部带导航注释；`index.html` 只剩 CSS + DOM + 一行模块入口，装配在 `src/main.js`）。

⚠️ 模块**没有**作用域隔离：`src/*.js` 顶层代码在 `import` 时就会跑，且模块之间**不共享词法世界** ——
在 src 里引用内联脚本里定义的名字不会报错，只会静默 `undefined`（被 `.catch()` 吞掉就是"GLB 静默不加载"）。
加东西前先读 [ENGINEERING-NOTES.md](ENGINEERING-NOTES.md) 附录「拆模块的两条破环通则」（原文留档于 [ROADMAP-2026.md](archive/ROADMAP-2026.md) 的「单文件拆模块」）。

| 节 | 内容 |
|---|---|
| 0 · 配置与工具 | `CFG` 常量、可复现随机 `mulberry32`（固定种子，每次刷新形态一致）、启动失败兜底、`BOOT` / `bootMark` |
| 0d · 上下文恢复（`src/00d-ctx.js`） | 2026-11-28：WebGL 上下文丢失/恢复协调内核（纯逻辑）。所有者 pmrem→shadow→water→post→canvas 逐类恢复、失败隔离、多次恢复不增长；逃生口 `?ctxrestore=0` 回旧接线；门禁 `context-restore-guard` |
| 1 · 材质库 | Canvas 程序化贴图（筒瓦/青砖/草地/池底/匾额/水墨/太湖石/水波法线/**桃花瓣**）+ 天气角色注册 + 风场注入 |
| 2 · 渲染器 / 相机 / 控制器 | GPU 档位、像素预算、超采样、OrbitControls、天空球（含长曝光星轨相位 `uStarRot`） |
| 3 · 通用构件工厂 | 中式屋顶（起翘/脊/瓦）、斗拱、窗格四式、挂落、美人靠、墙段、匾额对联 |
| 4 · 建筑 | 远香堂 / 水榭 / 游廊 |
| 5 · 水体 · 桥 · 驳岸 | 池塘形状与池底、Reflector 水面、驳岸石、石拱桥、汀步 |
| 6 · 植被 | 竹 / 柳 / 紫藤 / 芭蕉 / 荷 / 睡莲 / 莲蓬 / 水草 / 芦苇 / **桃（叶·花·果·落花）** / 涟漪池 / 锦鲤 / 太湖石峰 / **夏夜萤火虫** |
| 7 · 地面 · 围墙 · 远山 | 草地、青砖铺地、粉墙、四层远山 |
| 8 · 组装场景 | 全园摆放 + 人物（四分区分色 + 日程 + 步态）+ **开场运镜**（3 关键帧状态机）+ **带字幕巡游** |
| 9 · 灯光 | 平行光 + 阴影按需更新 + 环境补光 + 半球光 + 几何校验 + 静态合并 |
| 10 · 后处理 | MSAA 渲染目标 + GTAO + Bloom + 自研调色 + Output |
| 12 · 环境时序系统 | 三轴预设表、组合规则、过渡、天气表现、积雪/湿润注入、雨雪粒子、UI 同步、**偶得·随机景色**、**丁达尔体积光** |
| 11 · 循环与自适应 | 主循环、**分帧暖编译 `warmBoot`**、程序化音景、明信片 + **长曝光合成**、stats 面板（**注意：第 11 节排在文件末尾**） |
| 11d · 音景（`src/11d-sound.js`） | 2026-11-28 从 11-loop 移出的程序化音景 `createSoundscape(deps)`：六层合成、纯函数 `plan()`、脚步/水声/风铃/雷声调度；ENV/WIND 等依赖由 11-loop 原位注入 |
| 11e · 明信片（`src/11e-postcard.js`） | 2026-11-28 从 11-loop 移出的 `createPostcards(deps)`：普通明信片（先渲一帧再取像素）、印章装裱、长曝光堆积、四季四联；零 import，`windClock`/`waterSurface` 活绑定以取值函数注入；11-loop 保留同名导出包装 |
| 16 · 人物（`src/16-actors.js` + 16a–16e） | 2026-12-17 硬化批：从 6 千行单文件拆出四卷，`16-actors.js` 只留调度本体（`advance` / `tickVisit` / `tickCarriage` / `tickRoute` / `tickSwingDirector` 等状态机），函数体逐字节未改；行为等价由 `actor-replay-unit` 逐帧基线 + `runtime-edge-unit` / `visit-edge-unit` / `visit-carriage-guard` 把守 |
| 16a · 人物道具（`src/16a-actor-props.js`） | 早先拆出的茶具/笔/卷轴/草料等手持道具与 `makeDefShaper` / `fidget*` 纯函数（本批之前已在） |
| 16b · 写意标注（`src/16b-artistic-note.js`） | `?notes=1` 导览字幕出处的文案表（本批之前已在） |
| 16c · 姿态 IK（`src/16c-actor-ik.js`） | 2026-12-17 硬化批一：31 个顶层节点的正堂端坐手臂 IK 簇 —— `setS` 骨骼姿态写入、`handOrient` / `hallArmIK` / `fingerReset` / `armBase*Of`；跨模块写入只走 `setArmCtx` / `setSetA`，`_poseQ` / `_SB` 共享同一批对象 |
| 16d · 材质与落位收尾（`src/16d-actor-finish.js`） | 2026-12-17 硬化批二：37 个顶层节点 —— `dyeMaterial` / `liveryMaterial` / `markLiverySkin` / `silkifyGlbMaterial` / `addMadamFinery` / `settleActor` / `repairLaborerSkin` / `sampleFloor*` / `hideProcedural` 与四张手臂姿势常量 |
| 16e · 人物定义表（`src/16e-actor-defs.js`） | 2026-12-17 硬化批三：`DEFS_RAW`（367 行纯数据）与它独占的 `WALK_K` / `LADY_SPOT` / `GARDEN_WALK` / `GARDEN_HOURS` / `LADY_YAW` / `HOST_GREET_PTS`；只 import `14-props` 与 `16a-actor-props`，不引入新环 |
| 16f · 马夫作业对象与寻路（`HORSE_CAP`、`GROOM_H`、`horsePose`、`horseOffset`、`segClosest`、`inStableBlock`、`allHorseCapsules`、`pushOutOfHorses`、`groomCars`、`groomOccupied`、`groomPath`）（`src/16f-actor-groom.js`） | 2026-12-18 硬化批二十七：从 `16-actors.js`（原 4649 行）原样搬出原 L1541–L1776（236 行，马夫作业对象白马的现算位姿 / 马体胶囊避让 / 44×43 网格寻路整簇）；8 个声明行只补 `export ` 前缀、函数体逐字节未改，244 行 = 头注释 4 + import 2 + 空行 1 + 原文 236；只吃 `THREE` 与 `15-stable` 的 `horseLifeDebug`/`stableTravel`，不 import `16-actors`；`16-actors.js` 4649→4415 行（−234，仍 >1500 属硬限、冻结值只降），余部 `import { GROOM_H, _gA, HORSE_AVOID, groomHorse, horsePose, horseOffset, pushOutOfHorses, allHorseCapsules, groomCars, groomOccupied, groomPath } from './16f-actor-groom.js';` 后 `export { allHorseCapsules, groomCars, groomOccupied, groomPath };` 原样转出同一绑定（`probe/stable-regression-guard.mjs` 的 `nav.*` 零改动）；`routeToHorse`/`groomGoals` 留 `16-actors`；`sw.js` 102 模块 / `CACHE v100`。 |
| 16g · 演员共享基座 + 花圃秋千导演簇（`ACTORS`、`_t`、`STEP_LEN`、`GAIT`、`TURN_GATE`、`SIT`、`det`、`approach`、`actorRef`、`turnToward`、`angDiff`、`startTrip`、`SWING_SIT`、`SWING_AMP`、`SWING_STOP`、`SWING_DIR_ON`、`SWG`、`swingOwns`、`tickSwingDirector`、`addActorTime`）（`src/16g-actor-swing.js`） | 2026-12-18 硬化批二十八：从 `16-actors.js`（原 4415 行）原样搬出 9 段共 237 行（原 L46 `const ACTORS = []`、L48 `let _t = 0`、L78–L112 步态常数块、L124–L146 坐凳 `SIT`、L986–L992 `det`/`approach`、L1304 `actorRef`、L1306–L1314 `turnToward`、L1355–L1360 `angDiff`、L1535–L1541 `startTrip`、L1068–L1214 花圃秋千导演簇 147 行）；18 个声明行只补 `export ` 前缀、函数体逐字节未改，257 行 = 头注释 5 + import 4（`HOOKS`/`groundHeight`/`ease01`/`WALK_K`）+ 空行 + 原文 237 + 尾块 3（`export function addActorTime(dt){ _t += dt; }`，跨模块不能给导入绑定赋值 ⇒ 原 `tickActors`/`actorStep` 两处 `_t += d;` 改走它）；不 import `16-actors`；`16-actors.js` 4415→4179 行（−236，仍 >1500 属硬限、冻结值只降），余部在 16f 转出行后插一行 `import { ACTORS, _t, STEP_LEN, GAIT, TURN_GATE, SIT, det, approach, actorRef, turnToward, angDiff, startTrip, SWG, SWING_SIT, SWING_STOP, SWING_DIR_ON, swingOwns, tickSwingDirector, addActorTime } from './16g-actor-swing.js';`；`probe/physics-consistency.mjs`、`probe/runtime-edge-unit.mjs` 读源改指 16g（期望值不变）；`sw.js` 103 模块 / `CACHE v101`。 |
| 16h · GLB 人物装载（`SIDES`、`loadActor`）（`src/16h-actor-load.js`） | 2026-12-18 硬化批二十九：从 `16-actors.js`（原 4179 行）原样搬出 2 段共 257 行（原 L62 `const SIDES = ['Left', 'Right'];` 1 行、原 L592–L847 `function loadActor(def){ … }` 256 行）；2 个声明行只补 `export ` 前缀、函数体逐字节未改，276 行 = 头注释 7 + import 9 + 空行 + 原文 257；依赖 THREE、scene/renderer（02-scene）、groundHeight（05-water）、markCasterBoxDirty（09-lights）、HOOKS（00-config）、createGLTFLoaderWithDecoders（06e-assets）、16a 道具/捏形、16d 材质/服色/落位收尾、16g 共享基座 `ACTORS`/`STEP_LEN`/`det`，不 import `16-actors`；`16-actors.js` 4179→3921 行（−258：删 L33 `createGLTFLoaderWithDecoders` 导入、L848 多余空行，L36/L40 两条 import 剔除只随簇走的 4 + 15 个名字，余部在 16g import 行后插一行 `import { SIDES, loadActor } from './16h-actor-load.js';`，自证逐字节可还原）；`_BN` IIFE 与 `advance` 仍留 16-actors、从 16h 只读导入 `SIDES`；`loadActor` 内 `(gltf) => {…}` 回调（246 行）随搬走，成为 16h 的 `(anon#1)`；`probe/runtime-edge-unit.mjs` 的 madam 首饰调用点断言改读 16h（期望值不变）；`sw.js` 104 模块 / `CACHE v102`。 |
| 16i · 人物名册装配（`DEF_SHAPE`、`DEFS`、`seatedDefs`、`buildActors`、`buildSeatedActors`）（`src/16i-actor-roster.js`） | 2026-12-18 硬化批三十：从 `16-actors.js`（原 3921 行）原样搬出 2 段共 85 行（原 L47 `let _built = false;` 1 行、原 L583–L666 `DEF_SHAPE`/`DEFS`/`seatedDefs`/`buildActors`/`_seatedBuilt`/`buildSeatedActors` 84 行）；`DEFS`、`seatedDefs` 两个声明行只补 `export ` 前缀，函数体逐字节未改，100 行 = 头注释 8 + import 5 + 空行 + 原文 85 + 尾换行；依赖 `PROP_SPOTS`/`SEAT_SPOTS`（14-props）、`makeDefShaper`（16a）、`DEFS_RAW`（16e）、`SIT`（16g）、`loadActor`（16h），不 import `16-actors`；`16-actors.js` 3921→3836 行（−85：删 L22 `PROP_SPOTS`/`SEAT_SPOTS` 导入、L47、L583–666 与 L667 多余空行，L35 剔 `makeDefShaper`、L41 剔 `DEFS_RAW`、L45 只留 `SIDES`，其后插 import + `export { buildActors, buildSeatedActors, DEFS, seatedDefs }` 两行原样转出，自证逐字节可还原）；`08-assemble.js` 的 `import { buildActors, buildSeatedActors }` 与 `probe/_actor-sim/hooks.mjs` 的 `EXTRA`（`DEFS as __DEFS, seatedDefs as __seatedDefs`）零改动；`sw.js` 105 模块 / `CACHE v103`。 |
| 16j · 演员走路层（让行 `YIELD`/`walkerPos`/`stepBlocked`/`yieldNow`、跟随 `tickFollow`、航点巡游 `tickRoute`）（`src/16j-actor-route.js`） | 2026-12-18 硬化批三十一：从 `16-actors.js`（原 3836 行）原样搬出 3 段共 157 行 + 中间空行 2（原 L585–L612 让行簇 28 行、L614–L658 `tickFollow` 45 行、L660–L743 `tickRoute` 84 行）；`walkerPos`/`stepBlocked`/`yieldNow`/`tickRoute` 4 个声明行只补 `export ` 前缀，函数体逐字节未改，173 行 = 头注释 9 + import 4 + 空行 + 原文 159 + 尾换行；依赖 `HOOKS`（00-config）、`camera`（02-scene）、`allHorseCapsules`/`groomCars`/`groomHorse`/`groomOccupied`（16f）、`GAIT`/`TURN_GATE`/`det`/`approach`/`actorRef`/`turnToward`/`swingOwns`（16g），不 import `16-actors`；`16-actors.js` 3836→3678 行（−158：删 L585–743，L43 的 16g 名单剔 `TURN_GATE`/`swingOwns` 只留 17 名，L46 后插一行 `import { tickRoute, walkerPos, stepBlocked, yieldNow } from './16j-actor-route.js';`，自证逐字节可还原）；`advance` 的 `tickRoute(a, dt)` 与 `drivePair`/`driveTour` 的让行调用点原文未动；`sw.js` 106 模块 / `CACHE v104`。 |
| 16k · 迎客并排与入座簇（并排常量 `PAIR`、入座常量 `SEAT`、`yawToOther`、`offsetPath`、`pathTable`/`pathAt`（私有 `pairPointAt`）、`giveRoute`、`seatOne`、`drivePair`）（`src/16k-actor-pair.js`） | 2026-12-18 硬化批三十二：从 `16-actors.js`（原 3678 行）原样搬出 3 段共 194 行 + 圆整模块头（原 L434–L445 `PAIR` 12 行、L475–L496 `SEAT` 22 行、L591–L750 路径/落座/并排驱动 160 行）；9 个声明行（`PAIR`/`SEAT`/`yawToOther`/`offsetPath`/`pathTable`/`pathAt`/`giveRoute`/`seatOne`/`drivePair`）只补 `export ` 前缀，函数体逐字节未改，`pairPointAt` 保持私有，213 行 = 头注释 12 + import 4 + 空行 3 + 原文 194 + 尾换行；依赖 `ease01`（16a）、`WALK_K`/`HOST_GREET_PTS`（16e）、`GAIT`/`angDiff`/`approach`（16g）、`walkerPos`/`stepBlocked`/`yieldNow`（16j），不 import `16-actors`；`16-actors.js` 3678→3483 行（−195：删 L434–446、L475–496、L590–750 共 196 行，L47 后插一行 `import { PAIR, SEAT, yawToOther, offsetPath, pathTable, pathAt, giveRoute, seatOne, drivePair } from './16k-actor-pair.js';`，自证逐字节可还原；`tickVisit` 等调用点原文未动，`actorTune` 仍原样返回 `SEAT`）；`sw.js` 107 模块 / `CACHE v105`。 |
| 16l · 马车到访摆位与站位簇（门外见面点 `MEET_HOST`/`MEET_GUEST`、残雪门槛 `VISIT_SNOW`、车局部→世界 `carPoint`/`carSeat`、`setRide`、绕马路线 `routeToHorse`、马夫实时站位 `groomGoals`（私有 `_gGoal`）、访客下车路线 `GUEST_ALIGHT`）（`src/16l-actor-car.js`） | 2026-12-18 硬化批三十三：从 `16-actors.js`（原 3483 行）原样搬出 6 段共 62 行 + 圆整模块头：A 原 L441–442 `MEET_HOST`/`MEET_GUEST`（2 行）、B 原 L590–591 残雪门槛注释 + `VISIT_SNOW`（2 行）、C 原 L593–609 注释 + `carPoint`/`carSeat`/`setRide`（17 行）、D 原 L611–622 `routeToHorse`（12 行）、E 原 L623–644 站位注释 + `_gGoal` + `groomGoals`（22 行）、F 原 L646–652 访客路线注释 + `GUEST_ALIGHT`（7 行）；10 个声明行只补 `export ` 前缀，函数体逐字节未改，`_gGoal` 保持私有；84 行 = 头注释 13 + import 3 + 空行 1 + 原文 62 + 段间空行 5 + 尾换行；依赖 `STABLE_ROAD_PTS`（15-stable）、`_gA`/`HORSE_AVOID`/`groomHorse`/`groomPath`/`horseOffset`/`pushOutOfHorses`（16f）、`giveRoute`（16k），不 import `16-actors`；`16-actors.js` 3483→3422 行（−61：删 6 段 62 行，L48 后插一行 16l import，L41 的 16f import 摘掉 5 个不再用的名；自证逐字节可还原）；`sw.js` 108 模块 / `CACHE v106`。 |
| 16m · 人物姿态与手臂反解参数表簇（跪坐 `KNEEL`、正堂端坐 `HALL_SIT` / `HALL_SIT_SCHOLAR` / `HALL_SIT_GUEST`、车夫 `COACH_SIT`、车厢乘客 `CARRIAGE_SIT`、对弈两手 `GO_ARM`、抚琴肩肘腕指 `QIN_ARM` / `QIN_HAND`、井边孩童站位 `CHILD_WELL`）（`src/16m-actor-pose.js`） | 2026-12-18 硬化批三十四：从 `16-actors.js`（原 3422 行）原样搬出 4 段共 151 行纯数据表 + 圆整模块头：P1 原 L80–131 跪坐/厅堂/车夫/乘客坐姿（含全部注释与反解说明，52 行）、P2 原 L144–182 对弈 `GO_ARM`（39 行）、P3 原 L184–236 抚琴 `QIN_ARM` + `QIN_HAND`（53 行）、P4 原 L238–244 井边孩童 `CHILD_WELL`（7 行）；10 个声明行只补 `export ` 前缀，表体与注释逐字节未改；167 行 = 头注释 11 + import 1（`SIT` ← 16g-actor-swing.js，供 `COACH_SIT`/`CARRIAGE_SIT` 派生）+ 空行 1 + 原文 151 + 段间空行 3 + 尾换行；纯数据无函数无状态，不 import `16-actors`；`16-actors.js` 3422→3268 行（−154：删原 L79–131 与 L144–245 两段，L48 后插一行 16m import；自证逐字节可还原）；`sw.js` 109 模块 / `CACHE v107`。 |
| 06j · 雾絮场（`src/06j-mist.js`） | 2026-12-18 硬化批四：从 `06j-herbs.js`（原 844 行）原样搬出雾絮场簇 —— `makeMistSpriteTex` / `MIST_WHITE` / `MIST` / `makeMistField`（187 行，原 L658–844 逐字节未改）。依赖 THREE / TAU / mulberry32 / WIND / POND_RADII / fbm3；`06j-herbs.js` 保留转出（import + export 同一批绑定，调用方零改动），`MIST` / `MIST_WHITE` 仍是原可写对象。搬后 `06j-herbs.js` 656 行 ⇒ 退出模块债台账（还债第一笔） |
| 03a · 窗棂与小木作（`src/03a-windows.js`） | 2026-12-18 硬化批五：从 `03-factory.js`（原 856 行）原样搬出 L467–797（331 行原文；6 个对外符号仅补 `export`）—— 窗棂纹样（步步锦/之字/冰裂/宫式/灯笼锦）+ `buildLatticeMesh` + `makeQueTu` / `makeGuaLuo` / `makeJiangnanWindow` / `makeChangChuang` / `makeLatticePanel`；`03-factory.js` 只留 2 行门面转出、856→528 行（退出模块债台账）；`audit-fix-unit` 的芯仔断言改读新文件。 |
| 01c · 花木/器物贴图（`src/01c-textures-flora.js`） | 2026-12-18 硬化批六：从 `01b-textures.js`（原 881 行）原样搬出尾部 357 行（原 L525–881）—— `makeWillowCurtainTex` / `makePeachPetalTex` / `makeLotusPetalTex` / `makePlumPetalTex` / `makePlumBarkTex` / `makeBlueWhiteTex` / `makePalaceSilkTex` / `makeLampGlowTex` 与 4 个懒缓存；只吃 `THREE` + `mulberry32`/`TAU`（局部固定种子，不碰全局随机流）；`01b-textures.js` 881→529 行（末尾 3 行门面转出）。 |
| 04a · 厅堂陈设（`src/04a-hall-furnishing.js`） | 2026-12-18 硬化批七：从 `04-buildings.js`（原 858 行）原样搬出原 L15–128（114 行）—— `HALL_FURNISH_ON`（`?furnish=0` 逃生口）+ `makeHallFurnishing`（翘头案、东瓶西镜、座屏、六角宫灯）；只吃 `THREE` / `mesh` / `box` / `MAT` / `HALL_GLOW`；`04-buildings.js` 858→747 行（门面转出）。 |
| 06h · 特置立峰（`src/06h-hero-stone.js`） | 2026-12-18 硬化批八：从 `06h-rock.js`（原 923 行）原样搬出原 L12–576（565 行）—— 横幅注释 + `hash3i` / `vnoise3` / `fbm3` / `segDist` / `surfaceNets` + `makeTaihuHeroGeo`（SDF 隐式场 + Surface Nets）；只吃 `THREE` / `TAU` / `mulberry32`；`06h-rock.js` 923→361 行（门面转出 `makeTaihuHeroGeo` / `fbm3`，峰群/卧石/驳岸石仍在原文件）。 |
| 11c · 轻提示与反馈出口（`src/11c-feedback.js`） | 2026-12-18 硬化批九：从 `11c-ux.js`（原 807 行）原样搬出原 L114–240 + L468–486（146 行）—— `⑤ 轻提示` `toast` / `feedback` / 队列 `enqueue`·`drain`·`armHide`·`showToast` / `FEEDBACK_CSS` / `ensureFeedbackCss` + 随注入表共用的 `SHORTCUT_CSS`；只吃 `MOTION`（`00c-ux`）；`11c-ux.js` 807→664 行（门面转出 `toast` / `feedback`）。 |
| 15h · 马的补件/上花纹/伪蒙皮（`src/15h-horse-skin.js`） | 2026-12-18 硬化批十：从 `15b-horse-rig.js`（原 1006 行）原样搬出原 L493–964（472 行）—— 补件与锚点（`taperedTube` / `snapAnchor` / `sideSurfacePoint` / `lowestSurfacePoint` / `HORSE_ANCHOR_APPROX` / `decorateHorseGeometry`）+ 伪蒙皮（`horseWeights` / `horsePivots` / `bakeHorseShading` / `installHorseRig`）；只吃 THREE / mergeGeometries / mulberry32；`15b-horse-rig.js` 1006→537 行（门面转出，调用方零改动）。 |
| 15i · 院外两条花街路与石灯笼（`src/15i-stable-road.js`） | 2026-12-18 硬化批十一：从 `15e-stable.js`（原 1305 行）原样搬出原 L18–762（745 行）—— `makeStableExitRoad`（出园新路）/ `stableRoadLampSpots`（路旁石灯笼桩位表，两条路共用的单份真值）/ `prebuildStableRoadLamps`（暖机前预建 8 盏真光源）/ `makeStableRoad`（进园石板路）；`STABLE_ROAD_PTS` / `STABLE_EXIT_PTS` 仍从 `15a-shared.js` 取入并原样转出；`15e-stable.js` 1305→560 行（只留马厩整组 `makeStable`，门面转出上述六名，调用方零改动）。 |
| 12k · 叠加特效门控 / 自然节拍 / 余韵状态机（`src/12k-gates.js`） | 2026-12-18 硬化批十二：从 `12a-presets.js`（原 1430 行）原样搬出原 L975–1430（456 行）—— `waterSunGates`（水面波光/池底焦散门控）/ `fxGates` / `dewWebGate` / `dewWebLayout`（晨露蛛网）/ `FIREFLY_WX` / `natureGates` / `windNature`（萤火虫等自然节拍门控）/ `lotusDropK` / `koiBreachRate` / `KOI_SWIM` 与 `koi*` 纯函数（鱼跃/游速/摆尾）/ `soundPlan` / `footstepVoice`（环境声与脚步声音计划）/ `HUMID_DEFAULT` / `airHumidity` / `aerialFromHumidity` / `LINGER` 与 `lingerInit` / `lingerReset` / `lingerStep` / `lingerEff` / `SURFACE_EPS` / `SurfaceGate`（雨雪后地面余韵状态机）；连同同文件 L686–692 的纯数学小件 `_clamp01` / `_sstep` / `sunAltDeg` 一并搬入（零 import）；12a 原位只留门面转出、1430→972 行（冻结值只降不销账，仍 >800）。 |
| 08g · 巡游步行环线 / 机位飞行 / 开场运镜 / 机位表（`src/08g-walk-cam.js`） | 2026-12-18 硬化批十三：从 `08d-tour.js`（原 1160 行）原样搬出原 L19–573（555 行）—— `WALK_ROUTE`（32 个射线实测航点的闭合环线（原注释另记 33 个取样点做了池内断言））/ `WALK_PATH` 与 `buildWalkPath` / `walkPointAt`（游鱼观者的行走取点）/ `WALKERS` 与 `WALK_SPEED`·`WALK_TURN`·`WALK_STRIDE`·`WALK_BOB`·`WALK_SWAY` 等步态常量 / `CAM_FLY` 单段飞行状态机（`flyTo` / `cancelCamFly` / `updateCamFly` / 越墙中间点 `wallArcPoint`）/ `INTRO` 三段开场运镜（`introActive` / `introStart` / `introCancel` / `updateIntro` / `introMaybeAuto`）/ `VIEWPOINTS` 机位表与 `buildViewpoints` / `gotoViewpoint`。08d 只留门面转出、1160→608 行（销账，13 个模块债）；留在 08d 的是「带字幕巡游 + 演示动线」。 |
| 12l · 时段 / 季节预设表（`src/12l-time-season.js`） | 2026-12-18 硬化批十四：从 `12a-presets.js`（原 972 行）原样搬出原 L420–636（217 行：`export const ENV_TIME = {` 晨/午/暮/夜 四档 + `export const ENV_SEASON = {` 春/夏/秋/冬 四档，连同它们之间的季节预设说明注释）与只被 `ENV_TIME` 的 `dusk` 档引用一次的 `DUSK_WARM`（原 L211，一行 `?duskwarm=0` 开关，随表搬来、在新文件保持私有）。新文件 227 行 = 头注释 7 + 空行 + `DUSK_WARM` 1 + 空行 + 原文 217；**零 import、零函数、无顶层副作用**；`12a-presets.js` 972 → 758 行（落入软限 800 内 ⇒ 台账销账），原位只留门面 `import { ENV_TIME, ENV_SEASON } from './12l-time-season.js'; export { ENV_TIME, ENV_SEASON };`，调用方零改动。 |
| 01a · 水面反射 / 辅助 pass / 高度雾 / 季节色调登记 / 远山材质（`src/01a-surface.js`） | 2026-12-18 硬化批十五：从 `01-materials.js`（原 1183 行）原样搬出原 L9–412（404 行原文逐字节未改）—— `WATER_REFLECT_SHADER`（水面反射 shader 的 uniform 表与 GLSL）/ `waterSurface`·`setWaterSurface`·`getWaterSurface`（水面反射单例）/ `auxPass`·`setAuxPass`·`getAuxPass`·`AUX_PASS_HIDDEN`（GTAO 法线-深度辅助 pass 的状态与隐藏名单）/ `HFOG`·`setHFogQuality`（高度雾 uniform 登记表与档位降级）/ `SEASON_TINT_REGISTRY`·`registerSeasonTint`（季节色调登记）/ `makeDistantMat`（85 行，远山专用 ShaderMaterial，谷底沉雾·脊线留实·绕园连续噪声）。新文件 416 行 = 头注释 8 + import 3（THREE；CFG,BOOT,bootMark；waterNormalTex）+ 空行 1 + 原文 404；不反向 import 01-materials。`01-materials.js` 1183 → 784 行（落入软限 800 内 ⇒ 台账销账），原位只留门面 `import {…13 名…} from './01a-surface.js'; export { 同一批 13 名 };` + `export { BOOT, bootMark };`（启动计时转出仍从 00-config 直接转出），调用方零改动。 |
| 14a · 陈设几何工厂（后半）：香炉 / 竹帘 / 文房 / 卷轴挂画 / 古井 / 木桶 / 辘轳 / 花街铺地（`src/14a-props-craft.js`） | 2026-12-18 硬化批十六：从 `14-props.js`（原 1299 行）原样搬出原 L582–1130（549 行原文逐字节未改：`makeCenser` / 竹帘卷放状态机 `setBlindsRoll`·`toggleBlinds`·`blindsRolled`·`blindsRoll`·`updateBlinds` 与 `makeBambooBlind` / `makeStationery` / `makeHangingScroll` / `WELL_TOP_H` + `makeWell` / `BUCKET_R`·`BUCKET_H`·`BUCKET_HANDLE_H` + `makeWoodBucket` / `makeWellWindlass` / `makeFlowerLane`），并随簇带走私有抖动流 `PR = mulberry32(20261005)` / `jr` / `TAU3`（原 L21–25：`jr` 补 `export`，留在 14-props 的 `makeStoneTableSet`·`makeFlowerStand`·`makeWaterVat` 经门面 import 回同一函数对象，抽取序列一位不变）。新模块零反向依赖；14-props 原位留 17 名门面转出，调用方零改动；`14-props.js` 1299 → 752 行（销账），模块债 11 → 10。 |
| 08h · 停栖蜻蜓群与荷花费/泳龟/水禽预抽表（`src/08h-aquatic-fauna.js`） | 2026-12-18 硬化批十七：从 `08c-aquatic.js`（原 1084 行）原样搬出原 L40–367（328 行原文逐字节未改，仅给 6 个声明补 `export ` 前缀 + 文件尾一行别名导出 `export { LR as LOTUS_RNG, lrr as AQUATIC_LRR };`）：停栖蜻蜓群（`PERCH_WIND` / `PERCH_RIDE` / `PERCH_LIFT` / `perchShowOK` / `setPerchShowOK` / `perchWindOffset` / `makePerchingDragonfly` / `anchorVisible` / `pickPerchAnchor` / `anchorWorldPoint` / `updatePerchingDragonflies` + 私有种子流 `perchRnd`）与纯声明数据表（`lotusSpots` / `LR` / `lrr` / `GLB_LOTUS_STEM_H` / `swimTurtles` / `SWIM_TURTLE_DRAW` / `swimDucks` / `DUCK_ON` / `DUCK_KIND` / `duckRnd` / `DUCK_DRAW` / `DUCK_ORBITS`）。`LR`/`lrr` 是有状态闭包（`mulberry32(20260922)`），仍以原名留在新模块内、只以带前缀的别名 `LOTUS_RNG`/`AQUATIC_LRR` 转出（通用短名原名导出会被 import-audit 误判成 01c-textures-flora 缺 import），`08c-aquatic` 门面 `as` 回原名 ⇒ 同一函数对象、预抽顺序一位不动。`08c-aquatic.js` 1084 → 764 行，落入软限内 ⇒ 台账销账；`buildAquatic`（683 行）/ `separateLilyPads`（210）/ `(anon#12)`（156）三个函数债留在余部不动。 |
| 08i · 特置立峰·云根（池南岸水际太湖石）（`src/08i-hero-stale.js`） | 2026-12-18 硬化批十八：从 `08-assemble.js`（原 1019 行）原样搬出原 L493–862（370 行，其中 L510–862 的 `heroStones` 353 行只有两行改形：`deferBootFirst('立峰·云根', function heroStones(){` → `export function heroStones(){`、末行 `});` → `}`，函数体逐字节未改）：`HERO_POS` 预计算块 + 石矶 + 主峰（`proc` / `?heroSrc=glb` 试水件）+ 两伴石 + 石根草叶 + 「云根」题名石刻 + 回填 `hero`/`stele` 近观机位。**登记点留在 `08-assemble` 原位**（`deferBootFirst('立峰·云根', heroStones);`）：`deferBootFirst` 是 `unshift` 插队登记，立峰必须仍是最后一个 `unshift` 的才排在最前（队序 立峰 → 花圃 → 马厩 → 柳/竹…）；若新模块顶层自行登记，ESM 先求值依赖会早于马厩 / 花圃 / 竹 的登记，队序反转。新模块不反向 import `08-assemble`（无环）；对外只转出 `HERO_POS`（原样 `export let`）；`heroStones` 搬前不是导出名，这里只 import 回 `08-assemble` 供原位一行登记。`08-assemble.js` 1019 → 658 行，落入软限内 ⇒ 台账销账；函数键 `'08-assemble.js :: heroStones': 353` → `'08i-hero-stale.js :: heroStones': 353`。 |
| 08j · 人物动作状态机（`figSmooth` / `figHash` / `figWin` / `figActInit` / `tickFigureAction`）（`src/08j-figure-acts.js`） | 2026-12-18 硬化批二十三：从 `08b-figures.js`（原 2005 行）原样搬出原 L15 的 `_SIDES` 与原 L1788–2005 的人物动作状态机整段（218 行）共 219 行、原文逐字节未改 —— 块注释「人物动作状态机（2026-10-21 · 人物 P0）」三条纪律（只写 pivot 层不做 FK 重定向；相位由站位散列派生、不吃 `jr`/`WR`；起落一律用 `figSmooth` 包络）、`figSmooth`、`figHash`、`figWin`、`figActInit`（`userData.act = { kind, c, w, ph, period, spine, head, arms, hop }`，`ph = h * TAU`）、`export function tickFigureAction(f, dt)`（153 行整函数：按 `poseName` 定死动作种类，先生作揖 salute / 品茗举盏 sip / 对弈思考 board / 抚琴 qin / 书童小跳 hop / 仕女汲水 draw 六种，左右臂用 `_SIDES` 遍历）。新文件 225 行 = 头注释 3 + `import { TAU } from './00-config.js';` 1 + 空行 1 + 原 L15（`const _SIDES = [-1, 1];`）1 + 空行 1 + 原文 218；只导出原文里已 `export` 的 `tickFigureAction`，不 import `08b`；`_SIDES` 只被本切片用（且只出现一次，在 `tickFigureAction` 的 `for (const s of _SIDES)`），随切片走；切片对余部零引用（eslint-scope 算 `inside used outside: none`），入边只剩 00-config 的 `TAU`。`08b-figures.js` 2005 → 1788 行（仍 >1500 属硬限台账，冻结值只降、未销账）= 新头注释 5（原 L1 + 批二十三说明两行 + 原 L2–L3）+ 原 import 10 行（L4–L13，余部仍用 `THREE` / `TAU` 等）+ `import { tickFigureAction } from './08j-figure-acts.js';` + `export { tickFigureAction };`（先 import 再 export 列表，同一绑定）+ 空行 + 原 L17–L1786（1770 行逐字节未改：`jr`/`WR` 两条布局流、`FIG_HAIR`/`FIG_PALETTE`、材质与贴图小工、`makeScholar` / `makeChildScholar` / `makeSeatedScholar`、`buildFigures`、马倌喂料、提桶、看烟花一家 `buildWatchers` / `updateWatchers`）。`11-loop.js`（`tickFigureAction`）、`08-assemble.js`（`buildWatchers, updateWatchers` 等）与探针 `audit-fix-unit.mjs`（读的是余部的 `hemWeight` / `addHemFlutter` / `silk` 段）零改动；`sw.js` 98 模块 / `CACHE v96`。 |
| 08k · 人物材质/贴图/躯干小工簇（`figMat` / `silkSheenColor` / `figSilk` / `ROBE_HEM` / `hemWeight` / `addHemFlutter` / `figSkinMat` / `figFaceMatA` / `figFaceMatC` / `figClothTexture` / `FIG_EW` / `FIG_ED` / `profR`）（`src/08k-figure-dress.js`） | 2026-12-18 硬化批二十四：从 `08b-figures.js`（原 1788 行）原样搬出原 L102–L408 的材质/贴图/躯干小工簇整段（307 行）—— `figMat`（标准 PBR 衣料）、`SILK_ON`（`?silk=0` 逃生口，私有）、`silkSheenColor`、`figSilk`（丝绸 sheen 的 MeshPhysicalMaterial）、`ROBE_WIND_ON`（`?robewind=0`，私有）、`ROBE_HEM` / `hemWeight` / `addHemFlutter`（袍摆随风，吃 WIND 的 uTime/uWindGlobal/uWindVec/uRain，不消耗 `jr()`）、`FIG_SKIN`（私有）、`figSkinMat`、`figTexCache`（私有）、`figFaceTexture`（137 行脸贴图，零随机，函数债随搬家改归属、冻结值不变）、`figFaceMatA` / `figFaceMatC`、`figClothTexture`（白底乘色织物贴图）、`FIG_EW` / `FIG_ED`（一行两名）、`profR`（袍身轮廓半径线性内插）。新文件 314 行 = 头注释 4 + `import { THREE } from '../vendor.js';` + `import { WIND } from './01-materials.js';` + 空行 1 + 原文 307（逐行原文未改，仅 9 行声明加 `export ` 前缀：`figMat`/`figSilk`/`addHemFlutter`/`figSkinMat`/`figFaceMatA`/`figFaceMatC`/`figClothTexture`/`FIG_EW`+`FIG_ED` 同行/`profR`；原文自带 export 3 处 `silkSheenColor`/`ROBE_HEM`/`hemWeight` 不动）；导出 13 名，不 import `08b`，无依赖环。`08b-figures.js` 1788 → 1483 行（−305，首次降到 ≤1500 退出硬限台账，仍 >800 属软限台账、未销账）= 新头注释 7（原 L1 + 批二十四说明两行 + 原 L2–L5）+ 原 import 3（THREE/world/mesh；`WIND` import 行删去，08b 代码行不再用 WIND）+ 原 L10–L17 8 行 + `import { figMat, figSilk, addHemFlutter, figSkinMat, figFaceMatA, figFaceMatC, figClothTexture, FIG_EW, FIG_ED, profR } from './08k-figure-dress.js';` 1 行 + 空行 1 + 原 L19–L101（83 行：`jr`/`WR`、`FIG_HAIR`、`FIG_PALETTE`）+ 原 L409–L1788（1380 行：`makeScholar` 422 行 / `makeChildScholar` / `makeSeatedScholar` 270 行 / `buildFigures` / 马倌喂料 / 提桶 / `buildWatchers` / `updateWatchers` / `tickFigureAtmosphere` 等）。切片私有名 `SILK_ON`/`ROBE_WIND_ON`/`FIG_SKIN`/`figTexCache`/`figFaceTexture`/`document` 对余部零引用（已断言），余部以门面 import 接回 10 名同一绑定，调用方与 `08j-figure-acts.js` 零改动；`sw.js` 99 模块 / `CACHE v97`。 |
| 08l · 看烟花一家 watcher 簇（`FW_AIM` / `watchYaw` / `WATCHERS` / `wrapWatcher` / `buildWatchers` / `updateWatchers`）（`src/08l-figure-watchers.js`） | 2026-12-18 硬化批二十五：从 `08b-figures.js`（原 1483 行）原样搬出原 L1298–L1483 的看烟花一家整段（186 行，逐行原文未改，两个 `export function` 原样保留）—— `FW_AIM`（烟花空域中心，只抄 `12-env` 的 `FW_VOL` 中点常量、不 import）、`watchYaw`（朝向 = 指向空域中心的水平方位 `atan2`）、`WATCHERS`（私有数组）、`wrapWatcher(root)`（root→pivot 空组，逐帧动画只写 pivot，不碰 root 的 `position.y/rotation.x/rotation.z/visible`）、`buildWatchers()`（48 行：5 人 = 2 大人 3 孩童，建场期各吃一次 `WR()` 定相位/跳跃/转身/仰头，冬夜烟花出现时由 `updateWatchers` 门控）、`updateWatchers(dt, t)`（78 行：入口先 `driveWalkers(dt)` 巡游观鱼者、再 `setGoPiecesVisible(暴雨/大雪收棋)`（与 12-env `fowlGrounded` 同口径），随后按 `ENV.season === 'winter' && starAmount ≥ 0.5 && 无 storm/thunder/snow && rainAmount < 0.05` 门控驱动；孩童雀跃用 `air = sin(π·uu)` + 纵向压扁缓冲 + 换脚小跳 + 慢摆转身，大人只有极慢微摆；逐帧零随机）。新文件 197 行 = 头注释 4 + import 6（`THREE`←`../vendor.js`、`world`←`02-scene`、`TAU`←`00-config`、`ENV`←`12-env`、`setGoPiecesVisible`←`14-props`、`{ WR, makeScholar, makeChildScholar, driveWalkers }`←`08b-figures.js`）+ 空行 1 + 原文 186；导出 2 名（`buildWatchers` / `updateWatchers`），单向 import `08b`、`08b` 不 import 本模块 ⇒ 无依赖环。`08b-figures.js` 1483 → 1297 行（−186，只降；仍 >800 属软限台账、未销账）：新头注释 +2 行、删 `ENV` import 1 行（只被 `updateWatchers` 用）、`14-props` import 行去掉 `setGoPiecesVisible`、为 `08l` 补 `export ` 关键字 3 行（`makeScholar` / `driveWalkers` / `makeChildScholar`，函数体逐字节未改），其余 L2–L1296 逐字节保留。`08-assemble.js` L605 改 `import { buildWatchers, updateWatchers } from './08l-figure-watchers.js';`（L603 注释同步，调用点 `buildWatchers();` 与 `export { updateWatchers };` 不动，11-loop 经 08-assemble 转出零改动）；`sw.js` 100 模块 / `CACHE v98`。 |
| 08m · 点景人物工厂（`jr` / `WR` 两条布局流、造型与服色注释、`FIG_HAIR`、`FIG_PALETTE`、`figures`、`makeScholar`）（`src/08m-figure-makers.js`） | 2026-12-18 硬化批二十六：从 `08b-figures.js`（原 1297 行）原样搬出两段——原 L22–L104（83 行：`jr = mulberry32(20260924)` 呼吸相位流、`WR = mulberry32(20261009)` 只给 08l 看烟花一家用、人物造型/服色注释、`FIG_HAIR`、`FIG_PALETTE` 21 色）与原 L117–L539（423 行：`export const figures = []` 建场登记数组 + `makeScholar` 422 行站姿人物工厂），共 506 行逐行原文未改、原文 6 处 `export` 原样保留。新文件 516 行 = 头注释 4 + import 5（`THREE`←`../vendor.js`、`mesh`←`03-factory`、`groundHeight`←`05-water`、`TAU`/`mulberry32`←`00-config`、`{ figMat, figSilk, addHemFlutter, figSkinMat, figFaceMatA, figClothTexture, FIG_EW, FIG_ED, profR }`←`08k-figure-dress.js`）+ 空行 1 + 原文 506；导出 6 名（`jr` / `WR` / `FIG_HAIR` / `FIG_PALETTE` / `figures` / `makeScholar`）。**不 import `08b`**；`08b-figures.js` 以一行 import 接回并于下一行 `export { jr, WR, figures, FIG_HAIR, FIG_PALETTE, makeScholar };` 原样转出同一绑定（`08-assemble` / `08l-figure-watchers` / `16d-actor-finish` / `main` 的 import 与调用点零改动，`buildFigures()` 仍在 08b、仍由 `08-assemble` 在 `buildFigures();` 原位调用，`jr()` 消耗次序与次数逐字不变；两张随机流对象仍是同一枚）。`08b-figures.js` 1297 → **795 行**（−502：删原 L22–L104、L117–L539 与两行小注之外的重复空行，头注释 +2 行、`00-config` import 去掉不再使用的 `mulberry32`，`08k` import 不变——`makeChildScholar`/`makeSeatedScholar` 仍用全部 10 名；仍留 `PAV_FLOOR_Y`、`buildFigures`、马倌喂料簇、`makeChildScholar` 120 行、`makeSeatedScholar` 270 行），**≤800 行，从软限台账销账**（模块债 4 → 3，剩三硬限）。台账：删 `'08b-figures.js': 1297`，函数键 `'08b-figures.js :: makeScholar': 422` 改归属 `'08m-figure-makers.js :: makeScholar': 422`（冻结值不变）；`sw.js` 101 模块 / `CACHE v99`。 |
| 15j · 花圃底稿簇（地貌/物种表/几何小工/花街贴图，`src/15j-garden-flora.js`） | 2026-12-18 硬化批十九：从 `15f-flower-garden.js`（原 1148 行）原样搬出原 L36–679（644 行原文逐字节未改）：`FG` / `DRIFTS` 常量表、`SPECIES` 物种表（含 `jasmine`/`paeonia`/`hosta`/`begonia` 四条顶层赋值）与 `MUM_BY_DRIFT`、`GARDEN2_ON`、`TER`/`gy`、`blobR`/`blobEdge`/`ss`/`scatterDrift`、`headGeo`/`bladeClump`/`shrubMound`/`wintersweetSkeleton`(私有 `mulberry32(41)`)/`branchPoint`/`twigGeo`/`stoneGeo`/`growMat`/`growDepthMat`/`stalkGeo`/`_m4`·`_q`·`_p`·`_s`·`_c`·`_Y`/`WINTERSWEET_BRANCHES`、`plantSpecies`/`bladeClumpTop`、`canvasTex`/`iceCrackTex`、`PLAZA_A`/`PLAZA_RC`/`PLAZA_P`/`plazaOutline`/`huajieTex`、`pathRibbon`/`plazaPatch`/`terraceTop`。新文件 673 行 = 头注释 18 + 只含切片所需 import 6 行 + 空行 + 原文 644 + 尾段别名导出 4 行。`15f-flower-garden.js` 1148 → 511 行（落入软限 800 内 ⇒ 台账销账），原位留门面：`import { FG, DRIFTS, SPECIES, GARDEN2_ON, MUM_BY_DRIFT, TER, blobR, blobEdge, scatterDrift, plantSpecies, iceCrackTex, huajieTex, pathRibbon, plazaPatch, terraceTop, gardenY as gy, gardenStoneGeo as stoneGeo, gardenM4 as _m4 } from './15j-garden-flora.js';` + `export { FG, DRIFTS, GARDEN2_ON };`；`gy`/`stoneGeo`/`_m4` 三个通用短名在新模块里以别名 `gardenY`/`gardenStoneGeo`/`gardenM4` 转出、门面 `as` 回原名（同一绑定，避开 import-audit 对跨模块同名局部变量的误判）。余部（`makeFlowerGarden` 438 行、`GARDEN_BANANA`、`FLOWER_GARDEN`、`ease`/`chan`、`tickFlowerGarden` 与 `SPECIES.ophio` 追加）一行未改，`08-assemble` / `11-loop` 对 `15f` 的 import 零改动；`huajieTex`（152 行）与其中匿名回调 `(anon#7)`（150 行）随簇搬到新模块，函数键只改归属、冻结值不变。顶层求值（`new THREE.Matrix4` ×5、`WINTERSWEET_BRANCHES = wintersweetSkeleton()`、`Object.freeze`）仍在模块求值期完成（`15f` 静态 import `15j` ⇒ ESM 先求值 `15j` 再求值 `15f` 余部，次序不变）。`sw.js` 94 模块 / `CACHE v92`。 |
| 12m · 流星雨（夜空光痕粒子 + 共用 skyAt 工具，`src/12m-meteors.js`） | 2026-12-18 硬化批二十：从 `12b-sky.js`（原 1125 行）原样搬出原 L811–1125（315 行，流星雨整段直到文件末行：`METEORS` 状态、私有流 `mulberry32(20261010)` 的 `_mtr`/`mtR`、`MT_N`/`MT_R` 等常量、`_mtStart`~`_mtTmp2` 粒子状态数组、`MT_RADIANT`/`MT_PAL`/`MT_WSUM`、`mtPickColor`/`mtRadiantDir`/`mtSpawn`、模块期建网格的裸块、`_mtOn` 门控、`setMeteorsForce`/`meteorState`/`tickMeteors`）与闪电/流星共用的 `skyAt` 工具原 L67–84（18 行：`_lnNd` + 反投影注释 + `skyAt` 声明；归新模块持有并导出，这 18 行里只有 `skyAt` 声明行前加了 `export ` 关键字，函数体与注释一字未动）。新文件 349 行 = 头注释 9 + import 3（`THREE` / `camera, scene` / `mulberry32`）+ 空行 + `let ENV` 与 `bindMeteorEnv` 2 行 + 空行 + 原文 18 + 空行 + 原文 315。`12b-sky.js` 1125 → 793 行（落入软限 800 内 ⇒ 台账销账），头部 import 原样保留，另加 `import { skyAt, bindMeteorEnv, METEORS, setMeteorsForce, meteorState, tickMeteors } from './12m-meteors.js';` + `export { METEORS, setMeteorsForce, meteorState, tickMeteors };` 两行，`bindSkyEnv` 行尾追加 `bindMeteorEnv(state);`（12-env 仍调 `bindSkyEnv(ENV, () => applyEnv(ENV.cur))`，零改动），闪电与烟花余部（`LIGHTNING`/`lnStrike`/`tickLightning`/`_applySkyLightBoost`/烟花整段/`tickFireworks` 122 行）一行未改。`sw.js` 95 模块 / `CACHE v93`。 |
| 06o · 桃树骨架 `makePeachTree`（梅/桂借用）+ 挂灯/花苞/凋花实例清单与桃果材质、`FRUIT_STAGE_ON`（`src/06o-peach-tree.js`） | 2026-12-18 硬化批二十一：从 `06l-orchard.js`（原 1026 行）原样搬出四段共 791 行、原文逐字节未改 —— 原 L12–22（11 行：`treeLanternInsts` / `budMeshes` / `witheredMeshes` 三份可变数组、`TREE_LANTERN_MAT`（MeshBasic + toneMapped:false）、`MATB = { treeLantern }` 及各自注释）、原 L24–29（6 行：`baseY` 说明注释）、原 L30–802（773 行：`makePeachTree(x, z, scale = 1, baseY = 0, opts = {})` 整函数：私有流 `mulberry32((round(x*1000)*73856093) ^ (round(z*1000)*19349663))`、根颈/斜根、主枝/三级枝、枯枝挂灯 `InstancedMesh`、冠层叶幕壳、桃叶、桃花三态（花/苞/凋，`budMeshes`/`witheredMeshes` push 处未动）、桃果与落瓣、红梅青梅 `opts.greenFruit && FRUIT_STAGE_ON` 分支）、原 L814（`export const FRUIT_STAGE_ON = (() => { … fruitstage=0 … })()`）。新文件 800 行整 = 头注释 2 + import 6（`THREE, mergeGeometries` ← vendor；`mulberry32, TAU` ← 00-config；`tubeRadiusRamp` ← 06k-willow；`MAT` ← 01-materials；`mesh` ← 03-factory；`makeTreeLanternGeo, treeLanternColor, makePeachLeafGeo, makePeachFlowerGeo, makePlumWitheredGeo, makePlumBudGeo, makePeachFruitGeo` ← 06c-organs）+ 原文状态 11 + 原文 `FRUIT_STAGE_ON` 1 + 空行 + 原文 `baseY` 注释 6 + 原文函数 773。`06l-orchard.js` 1026 → 237 行（落入软限 800 内 ⇒ 台账销账）= 新头注释 4 + import 10（`THREE`；`mulberry32, TAU`；`MAT`；`mesh`；原两行「⚠️ 依赖方向必须走叶子模块」注释；`makePlumFlowerGeo, makeReedBladeGeo` ← 06c-organs；`import { makePeachTree, treeLanternInsts, budMeshes, witheredMeshes, TREE_LANTERN_MAT, MATB, FRUIT_STAGE_ON } from './06o-peach-tree.js';`；注释一行；`export { makePeachTree, treeLanternInsts, budMeshes, witheredMeshes, TREE_LANTERN_MAT, MATB, FRUIT_STAGE_ON };` 先 import 再 export 列表，同一绑定）+ 原 L803–1026 去掉已搬走的 L814（223 行：果与花生长阶段 `FRUIT_STAGE` / `stageInject` / `installFruitStages` / 顶层 `installFruitStages()` / `_fsv` / `applyFruitStages`、`makePlumTree`、`makeOsmanthusTree`、`makeOrchidPot`、孤立尾注释）。状态跟着桃树走 ⇒ 新模块不 import `06l`，`06l` import 新模块回用，调用方（`06i-trees` 门面）零改动；`06o` 的依赖（vendor / 00-config / 06k-willow / 01-materials / 03-factory / 06c-organs）无一可达 `06l`，无环。`sw.js` 96 模块 / `CACHE v94`。 |
| 15k · 马的生命行为层（`HORSE_LIFE` 状态机 / 步态相位 / 贴地软影 / 白雾网格 / 诊断）（`src/15k-horse-behavior.js`） | 2026-12-18 硬化批二十二：从 `15c-horse-life.js`（原 1112 行）原样搬出原 L23–391 共 369 行、原文逐字节未改 —— `HORSE_LIFE` 数组、`_sr = mulberry32(20261011)` 私有流、白雾临时对象 `_lifePP`/`_lifeDrift`、`horseLifeDebug` / `horseLifeState` / `tinkerPoseDebug` 诊断、`horseBreathMesh = makeBreathMesh('horseBreath', 48, 0.45)`、`HORSE_GAIT` 步态表、`_horseBlobMat` 与 `attachHorseBlob` 贴地软影、`GAIT_OFFSET` / `GAIT_KEYS` / `gaitPose(mode, phase, out)` 步态相位、`holdHorse`、`updateHorseGait(h, dt)`、`_leg4` / `anyBreathAlive`、`tickStableLife(dt)`（153 行：吃草/受喂/步态/甩尾/抬蹄/冬季白气 `BREATH.vis` 与 `breathFade(u)`）。新文件 378 行 = 头注释 3 + import 5（`mulberry32, HOOKS` ← 00-config；`_stT, advanceStableTime, applyTinkerPose, applyRodinPose, _tv` ← 15b-horse-rig；`THREE` ← vendor；`makeSoftAlphaTex` ← 15a-shared；`BREATH, makeBreathMesh, breathDrift, breathFade, writePuff, flushPuffs` ← 06n-breath）+ 空行 1 + 原文 369；只导出原文里已 `export` 的 14 个名字，不 import `15c`。`15c-horse-life.js` 1112 → 744 行（落入软限 800 内 ⇒ 台账销账）= 新头注释 6 + import/转出 13（余部仍用 `mulberry32, HOOKS` ← 00-config；`HORSE_GLB, installHorseRig, HORSE_TOTAL_H, tinkerBuffer, tinkerLoader, tinkerMaterial, markCoatPoints, slimNeck, TINKER_ANIM_BONES, markTinkerHorse` ← 15b-horse-rig；`THREE, mergeGeometries` ← vendor；`prRange` ← 15a-shared；`import { HORSE_LIFE, _sr, horseLifeDebug, horseLifeState, tinkerPoseDebug, horseBreathMesh, HORSE_GAIT, _horseBlobMat, attachHorseBlob, GAIT_OFFSET, gaitPose, holdHorse, updateHorseGait, tickStableLife } from './15k-horse-behavior.js';`；`scene, renderer` ← 02-scene；`tubeRadiusRamp` ← 06-vegetation；`markCasterBoxDirty` ← 09-lights；`mesh, box` ← 03-factory；`MAT` ← 01-materials；`createGLTFLoaderWithDecoders` ← 06e-assets；`markArtLicense` ← art-license；注释一行 `export { … };` 先 import 再 export 列表，同一绑定）+ 原 L19–22（4 行：空行、`_tinkerWarned` 只警告一次的注释两行、`let _tinkerWarned = false;`）+ 原 L392–1112（721 行逐字节：下载必须在求值期发起注释、`_horseSrc`/`horseSrcOnce`、`HORSE_MODEL = 'rodin'`、Rodin 换装 `settleRodin`/`bakeRodinGeometry`/`rodinSrcOnce`/`_RODIN_BOOT`/`rodinRigData`/`_rodinRigCache`/`rodinRigOf`、`_horseLoadStarted`/`rodinSlotModel`/`loadRodinHorses`、`loadStableHorses`（Tinker 分支仍读写本文件 `_tinkerWarned`）、`_horseCoat`/`horseCoatMaps`、`makeHorse`、尾注「可行驶的马车」）。`_tinkerWarned` 被余部读写 ⇒ 不能搬（否则给 import 赋值是只读绑定报错），留在 15c；切片对余部零引用，`15k` 只依赖 00-config / 15b-horse-rig / 15a-shared / 06n-breath / vendor ⇒ 无新增环（15c 原本就静态 import 06n-breath）。`15-stable.js` / `15d-carriage.js` / `15e-stable.js` 三处 import 一行未改；探针只改读源：`audit-fix-unit.mjs` 的 `src15c` 改读 `15k-horse-behavior.js`（`BREATH.vis` 与 `breathFade(u)` 两句随 `tickStableLife` 搬去，断言与正则不变）。`sw.js` 97 模块 / `CACHE v95`。 |
